#[path = "recovery.rs"]
mod recovery;
use file_id::{get_file_id, FileId};
pub use recovery::MoveRecord;
use serde::Serialize;
#[cfg(not(windows))]
use std::io::Write;
use std::{
    collections::HashMap,
    fs::{self, File, OpenOptions, ReadDir},
    io::{self, Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};

#[derive(Clone, Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub id: String,
    pub path: String,
    pub name: String,
    pub kind: String,
    pub size: u64,
    pub modified: String,
}
#[derive(Clone)]
struct Tracked {
    entry: Entry,
    path: PathBuf,
    identity: FileId,
}
type CursorKey = (String, bool);
struct ListedPage {
    entries: Vec<Tracked>,
    cursor: Option<ReadDir>,
    skipped: usize,
}
pub(crate) struct DirectoryRead {
    key: CursorKey,
    ticket: u64,
    folder: Tracked,
    cursor: Option<ReadDir>,
}
#[derive(Serialize)]
pub struct Page {
    pub entries: Vec<Entry>,
    pub done: bool,
    pub skipped: usize,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Moved {
    #[serde(skip)]
    copied_identity: Option<String>,
    pub undo_id: String,
    pub source_path: String,
    pub destination_path: String,
    pub name: String,
    pub status: String,
}
#[derive(Default)]
pub struct Workspace {
    recovery: recovery::Recovery,
    next: u64,
    installing: bool,
    tracked: HashMap<String, Tracked>,
    by_path: HashMap<PathBuf, String>,
    cursors: HashMap<CursorKey, ReadDir>,
    directory_reads: HashMap<CursorKey, u64>,
    next_read: u64,
}
fn error(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn stamp(metadata: &fs::Metadata) -> Result<String, String> {
    Ok(metadata
        .modified()
        .map_err(error)?
        .duration_since(UNIX_EPOCH)
        .map_err(error)?
        .as_nanos()
        .to_string())
}
fn ordinary(path: &Path) -> Result<(), String> {
    let meta = fs::symlink_metadata(path).map_err(error)?;
    if meta.file_type().is_symlink() {
        return Err("바로가기·심볼릭 링크는 직접 처리하지 않아요.".into());
    }
    // Junctions and other reparse points may lead outside the selected tree.
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if meta.file_attributes() & 0x400 != 0 {
            return Err("연결 폴더·재분석 지점은 제외해요.".into());
        }
    }
    if !meta.is_file() && !meta.is_dir() {
        return Err("일반 파일·폴더만 처리할 수 있어요.".into());
    }
    Ok(())
}
impl Tracked {
    fn read(path: &Path) -> Result<Self, String> {
        ordinary(path)?;
        let path = fs::canonicalize(path).map_err(error)?;
        let identity = get_file_id(&path).map_err(error)?;
        let meta = fs::metadata(&path).map_err(error)?;
        let entry = Entry {
            id: String::new(),
            path: path.to_string_lossy().into_owned(),
            name: path.file_name().unwrap_or(path.as_os_str()).to_string_lossy().into_owned(),
            kind: if meta.is_dir() { "directory" } else { "file" }.into(),
            size: meta.len(),
            modified: stamp(&meta)?,
        };
        Ok(Self { entry, path, identity })
    }

    fn check_identity(&self, kind: &str) -> Result<(), String> {
        ordinary(&self.path)?;
        if self.entry.kind != kind || get_file_id(&self.path).map_err(error)? != self.identity {
            return Err("항목이 바뀌었어요. 다시 선택해 주세요.".into());
        }
        Ok(())
    }
}

impl DirectoryRead {
    fn read_page(&mut self) -> Result<ListedPage, String> {
        self.folder.check_identity("directory")?;
        let mut cursor = match self.cursor.take() {
            Some(cursor) => cursor,
            None => fs::read_dir(&self.folder.path).map_err(error)?,
        };
        let mut entries = Vec::new();
        let mut skipped = 0;
        // Bound disk work as well as visible entries, including excluded links.
        for _ in 0..100 {
            let Some(item) = cursor.next() else {
                self.folder.check_identity("directory")?;
                return Ok(ListedPage { entries, cursor: None, skipped });
            };
            match Tracked::read(&item.map_err(error)?.path()) {
                Ok(entry) if entry.path.parent() == Some(self.folder.path.as_path()) => entries.push(entry),
                _ => skipped += 1,
            }
        }
        self.folder.check_identity("directory")?;
        Ok(ListedPage { entries, cursor: Some(cursor), skipped })
    }

    pub(crate) fn run(mut self, workspace: &std::sync::Mutex<Workspace>) -> Result<Page, String> {
        let result = self.read_page();
        workspace.lock().map_err(|_| "파일 작업을 다시 시작해 주세요.".to_string())?
            .finish_directory_read(self, result)
    }
}

impl Workspace {
    fn track(&mut self, path: &Path) -> Result<Entry, String> {
        Ok(self.register(Tracked::read(path)?))
    }

    fn register(&mut self, mut tracked: Tracked) -> Entry {
        // Reuse unchanged entries so a refresh does not invalidate queued files.
        if let Some(old) = self.by_path.get(&tracked.path).and_then(|id| self.tracked.get(id)) {
            if old.identity == tracked.identity
                && (tracked.entry.kind == "directory"
                    || (old.entry.size == tracked.entry.size && old.entry.modified == tracked.entry.modified))
            {
                return old.entry.clone();
            }
        }
        self.next += 1;
        tracked.entry.id = self.next.to_string();
        let entry = tracked.entry.clone();
        self.by_path.insert(tracked.path.clone(), entry.id.clone());
        self.tracked.insert(entry.id.clone(), tracked);
        entry
    }
    fn checked(&self, id: &str, kind: &str, unchanged: bool) -> Result<PathBuf, String> {
        let tracked = self.tracked.get(id).ok_or("항목을 다시 선택해 주세요.")?;
        tracked.check_identity(kind)?;
        if unchanged {
            let meta = fs::metadata(&tracked.path).map_err(error)?;
            if meta.len() != tracked.entry.size || stamp(&meta)? != tracked.entry.modified {
                return Err("원본이 변경됐어요. 다시 추가해 주세요.".into());
            }
        }
        Ok(tracked.path.clone())
    }
    pub fn connect(&mut self, path: &Path) -> Result<Entry, String> {
        let entry = self.track(path)?;
        if entry.kind != "directory" {
            return Err("폴더를 선택해 주세요.".into());
        }
        self.recovery_root(&entry.path);
        self.cursors.clear();
        self.directory_reads.clear();
        self.tracked.retain(|id, _| *id == entry.id);
        self.by_path.retain(|_, id| *id == entry.id);
        Ok(entry)
    }
    /// Attach an explicitly chosen source without resetting destination IDs or recovery scope.
    pub fn connect_source(&mut self, path: &Path) -> Result<Entry, String> {
        let entry = self.track(path)?;
        if entry.kind != "directory" {
            return Err("원본 폴더를 선택해 주세요.".into());
        }
        Ok(entry)
    }
    pub fn import_files(&mut self, paths: &[PathBuf]) -> Result<Vec<Entry>, String> {
        // Validate the complete selection before returning any queue entries.
        paths
            .iter()
            .map(|path| {
                let entry = self.track(path)?;
                if entry.kind != "file" {
                    return Err("폴더 대신 파일을 선택해 주세요.".into());
                }
                Ok(entry)
            })
            .collect()
    }
    pub(crate) fn begin_directory_read(
        &mut self, id: String, reset: bool, source: bool,
    ) -> Result<DirectoryRead, String> {
        let folder = self.tracked.get(&id).ok_or("폴더를 다시 선택해 주세요.")?.clone();
        let key = (id, source);
        if self.directory_reads.contains_key(&key) {
            return Err("이 폴더의 목록을 이미 읽고 있어요.".into());
        }
        self.next_read += 1;
        let ticket = self.next_read;
        self.directory_reads.insert(key.clone(), ticket);
        let cursor = self.cursors.remove(&key).filter(|_| !reset);
        Ok(DirectoryRead { key, ticket, folder, cursor })
    }

    fn finish_directory_read(
        &mut self, request: DirectoryRead, result: Result<ListedPage, String>,
    ) -> Result<Page, String> {
        if self.directory_reads.get(&request.key) != Some(&request.ticket) {
            return Err("기준 폴더가 바뀌었어요. 폴더를 다시 열어 주세요.".into());
        }
        self.directory_reads.remove(&request.key);
        let ListedPage { entries, cursor, skipped } = result?;
        let done = cursor.is_none();
        if let Some(cursor) = cursor {
            self.cursors.insert(request.key, cursor);
        }
        Ok(Page {
            entries: entries.into_iter().map(|entry| self.register(entry)).collect(),
            done,
            skipped,
        })
    }

    #[cfg(test)]
    fn list(&mut self, id: &str, reset: bool) -> Result<Page, String> {
        self.list_for_test(id, reset, false)
    }

    #[cfg(test)]
    fn list_source(&mut self, id: &str, reset: bool) -> Result<Page, String> {
        self.list_for_test(id, reset, true)
    }

    #[cfg(test)]
    fn list_for_test(&mut self, id: &str, reset: bool, source: bool) -> Result<Page, String> {
        let mut request = self.begin_directory_read(id.to_string(), reset, source)?;
        let result = request.read_page();
        self.finish_directory_read(request, result)
    }

    pub fn openable(&self, id: &str, directory: bool) -> Result<PathBuf, String> {
        let path = self.checked(id, if directory { "directory" } else { "file" }, false)?;
        if !directory {
            let ext = path
                .extension()
                .unwrap_or_default()
                .to_string_lossy()
                .to_lowercase();
            let documents = [
                "doc", "docx", "xls", "xlsx", "ppt", "pptx", "pdf", "hwp", "hwpx", "txt", "csv",
                "rtf", "png", "jpg", "jpeg", "gif", "webp", "bmp", "tif", "tiff", "mp3", "wav",
                "mp4", "mov", "zip",
            ];
            if !documents.contains(&ext.as_str()) {
                return Err("이 형식은 폴더 열기로 탐색기에서 직접 열어 주세요.".into());
            }
        }
        Ok(path)
    }
    pub fn set_installing(&mut self, installing: bool) {
        self.installing = installing;
    }
    fn rename_folder(
        &mut self, source_id: &str, target_id: &str, source: &Path, destination: &Path,
    ) -> Result<Moved, String> {
        let parent = source.parent().ok_or("원본 폴더가 없어요.")?;
        let target_parent = destination.parent().ok_or("목적지 폴더가 없어요.")?;
        let _source_parent = directory_guard(parent).map_err(error)?;
        let _target_parent = directory_guard(target_parent).map_err(error)?;
        if self.checked(source_id, "directory", false)? != source
            || self.checked(target_id, "directory", false)? != target_parent
            || fs::canonicalize(source).map_err(error)? != source
            || fs::canonicalize(target_parent).map_err(error)? != target_parent
        {
            return Err("폴더 위치가 바뀌었어요. 다시 선택해 주세요.".into());
        }
        let affected = |id: &str| self.tracked.get(id).is_some_and(|entry| {
            entry.path.starts_with(source) || entry.path == parent || entry.path == target_parent
        });
        self.cursors.retain(|(id, _), _| !affected(id));
        self.directory_reads.retain(|(id, _), _| !affected(id));
        rename_directory_exclusive(source, destination).map_err(|e| {
            if is_cross_device(&e) {
                "폴더는 같은 드라이브나 공유 위치 안에서 옮겨 주세요.".into()
            } else {
                format!("폴더를 옮기지 못했어요. 같은 이름·사용 중인 항목·접근 권한을 확인해 주세요. {e}")
            }
        })?;
        self.tracked.retain(|_, entry| !entry.path.starts_with(source));
        self.by_path.retain(|path, _| !path.starts_with(source));
        Ok(Moved {
            copied_identity: None,
            undo_id: String::new(),
            source_path: source.to_string_lossy().into_owned(),
            destination_path: destination.to_string_lossy().into_owned(),
            name: source.file_name().unwrap_or(source.as_os_str()).to_string_lossy().into_owned(),
            status: "폴더 이동 완료".into(),
        })
    }

    fn move_unrecorded(&mut self, source_id: &str, target_id: &str) -> Result<Moved, String> {
        if self.installing {
            return Err("업데이트 설치 준비 중에는 파일을 이동할 수 없어요.".into());
        }
        let source = self.checked(source_id, "file", true)?;
        let folder = self.checked(target_id, "directory", false)?;
        let name = source.file_name().ok_or("파일 이름을 확인할 수 없어요.")?;
        let target = folder.join(name);
        if source == target {
            return Err("이미 이 폴더에 있는 파일이에요.".into());
        }
        if fs::symlink_metadata(&target).is_ok() {
            return Err("같은 이름의 파일 또는 폴더가 있어요. 덮어쓰지 않았어요.".into());
        }
        let copied_identity = match rename_exclusive(&source, &target) {
            Ok(()) => None,
            Err(e) if is_cross_device(&e) => {
                Some(self.copy_verified(source_id, target_id, &source, &target)?)
            }
            Err(e) => return Err(format!("이동하지 못했어요. 원본 위치를 확인해 주세요. {e}")),
        };
        Ok(Moved {
            copied_identity,
            undo_id: String::new(),
            source_path: source.to_string_lossy().into_owned(),
            destination_path: target.to_string_lossy().into_owned(),
            name: name.to_string_lossy().into_owned(),
            status: "이동 완료".into(),
        })
    }
    fn copy_verified(
        &self,
        source_id: &str,
        target_id: &str,
        source: &Path,
        target: &Path,
    ) -> Result<String, String> {
        let run = || -> Result<String, String> {
            // Keep the destination directory from being renamed during publication on Windows.
            let _folder_guard =
                directory_guard(target.parent().ok_or("목적지 폴더가 없어요.")?).map_err(error)?;
            #[cfg(windows)]
            copy_exclusive(source, target).map_err(error)?;
            let mut input = source_for_copy(source).map_err(error)?;
            self.checked(source_id, "file", true)?;
            let mut options = OpenOptions::new();
            options.read(true).write(true);
            #[cfg(windows)]
            {
                use std::os::windows::fs::OpenOptionsExt;
                options.share_mode(windows_sys::Win32::Storage::FileSystem::FILE_SHARE_READ);
            }
            #[cfg(not(windows))]
            options.create_new(true);
            let mut output = options.open(target).map_err(error)?;
            let expected_hash;
            #[cfg(windows)]
            {
                // Native copy preserves Windows attributes and alternate data streams.
                expected_hash = digest_reader(&mut input)?;
            }
            #[cfg(not(windows))]
            {
                let mut hash = blake3::Hasher::new();
                let mut buffer = vec![0; 1024 * 1024];
                loop {
                    let count = input.read(&mut buffer).map_err(error)?;
                    if count == 0 {
                        break;
                    }
                    hash.update(&buffer[..count]);
                    output.write_all(&buffer[..count]).map_err(error)?;
                }
                expected_hash = hash.finalize();
            }
            output.sync_all().map_err(error)?;
            let saved_identity = get_file_id(target).map_err(error)?;
            output.seek(SeekFrom::Start(0)).map_err(error)?;
            let saved_hash = digest_reader(&mut output)?;
            if expected_hash != saved_hash {
                return Err("복사 내용이 일치하지 않아요.".into());
            }
            self.checked(source_id, "file", true)?;
            self.checked(target_id, "directory", false)?;
            input.seek(SeekFrom::Start(0)).map_err(error)?;
            if digest_reader(&mut input)? != saved_hash
                || saved_identity != get_file_id(target).map_err(error)?
            {
                return Err("복사 중 파일이 바뀌었어요.".into());
            }
            #[cfg(windows)]
            if alternate_streams(source)? != alternate_streams(target)? {
                return Err("파일의 추가 데이터가 일치하지 않아요. 원본을 유지해요.".into());
            }
            self.checked(source_id, "file", true)?;
            remove_copied_source(&input, source).map_err(error)?;
            Ok(format!("{saved_identity:?}"))
        };
        run().map_err(|e| format!("다른 드라이브로 이동 중 중단됐어요. 원본과 목적지를 확인해 주세요. 복사본이 남아 있을 수 있어요. {e}"))
    }
}
fn digest_reader(file: &mut File) -> Result<blake3::Hash, String> {
    let mut hash = blake3::Hasher::new();
    let mut buffer = vec![0; 1024 * 1024];
    loop {
        let n = file.read(&mut buffer).map_err(error)?;
        if n == 0 {
            break;
        }
        hash.update(&buffer[..n]);
    }
    Ok(hash.finalize())
}
#[cfg(windows)]
fn source_for_copy(path: &Path) -> io::Result<File> {
    use std::os::windows::fs::OpenOptionsExt;
    use windows_sys::Win32::Storage::FileSystem::{DELETE, FILE_GENERIC_READ, FILE_SHARE_READ};
    // Deny concurrent writes/deletes; deletion uses this same handle after verification.
    OpenOptions::new()
        .access_mode(FILE_GENERIC_READ | DELETE)
        .share_mode(FILE_SHARE_READ)
        .open(path)
}
#[cfg(not(windows))]
fn source_for_copy(path: &Path) -> io::Result<File> {
    File::open(path)
}
#[cfg(windows)]
fn directory_guard(path: &Path) -> io::Result<Option<File>> {
    use std::os::windows::fs::OpenOptionsExt;
    use windows_sys::Win32::Storage::FileSystem::{
        FILE_FLAG_BACKUP_SEMANTICS, FILE_SHARE_READ, FILE_SHARE_WRITE,
    };
    OpenOptions::new()
        .access_mode(0)
        .share_mode(FILE_SHARE_READ | FILE_SHARE_WRITE)
        .custom_flags(FILE_FLAG_BACKUP_SEMANTICS)
        .open(path)
        .map(Some)
}
#[cfg(not(windows))]
fn directory_guard(_: &Path) -> io::Result<Option<File>> {
    Ok(None)
}
#[cfg(windows)]
fn remove_copied_source(file: &File, _: &Path) -> io::Result<()> {
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::Storage::FileSystem::{
        FileDispositionInfo, SetFileInformationByHandle, FILE_DISPOSITION_INFO,
    };
    let info = FILE_DISPOSITION_INFO { DeleteFile: 1 };
    let ok = unsafe {
        SetFileInformationByHandle(
            file.as_raw_handle(),
            FileDispositionInfo,
            &info as *const _ as *const _,
            std::mem::size_of_val(&info) as u32,
        )
    };
    if ok == 0 {
        Err(io::Error::last_os_error())
    } else {
        Ok(())
    }
}
#[cfg(not(windows))]
fn remove_copied_source(_: &File, path: &Path) -> io::Result<()> {
    fs::remove_file(path)
}
#[cfg(windows)]
fn copy_exclusive(source: &Path, target: &Path) -> io::Result<()> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::CopyFileW;
    let from: Vec<u16> = source.as_os_str().encode_wide().chain(Some(0)).collect();
    let to: Vec<u16> = target.as_os_str().encode_wide().chain(Some(0)).collect();
    if unsafe { CopyFileW(from.as_ptr(), to.as_ptr(), 1) } == 0 {
        Err(io::Error::last_os_error())
    } else {
        Ok(())
    }
}
#[cfg(windows)]
fn alternate_streams(
    path: &Path,
) -> Result<std::collections::BTreeMap<String, blake3::Hash>, String> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::{
        Foundation::{HANDLE, INVALID_HANDLE_VALUE},
        Storage::FileSystem::{
            FindClose, FindFirstStreamW, FindNextStreamW, FindStreamInfoStandard,
            WIN32_FIND_STREAM_DATA,
        },
    };
    struct Streams(HANDLE);
    impl Drop for Streams {
        fn drop(&mut self) {
            unsafe {
                FindClose(self.0);
            }
        }
    }
    let wide: Vec<u16> = path.as_os_str().encode_wide().chain(Some(0)).collect();
    let mut data: WIN32_FIND_STREAM_DATA = unsafe { std::mem::zeroed() };
    let handle = unsafe {
        FindFirstStreamW(
            wide.as_ptr(),
            FindStreamInfoStandard,
            &mut data as *mut _ as *mut _,
            0,
        )
    };
    if handle == INVALID_HANDLE_VALUE {
        let e = io::Error::last_os_error();
        if e.raw_os_error() == Some(38) {
            return Ok(Default::default());
        }
        return Err(error(e));
    }
    let guard = Streams(handle);
    let mut result = std::collections::BTreeMap::new();
    loop {
        let end = data
            .cStreamName
            .iter()
            .position(|c| *c == 0)
            .unwrap_or(data.cStreamName.len());
        let name = String::from_utf16(&data.cStreamName[..end]).map_err(error)?;
        if name != "::$DATA" {
            let mut stream = path.as_os_str().to_os_string();
            stream.push(&name);
            result.insert(
                name,
                digest_reader(&mut File::open(Path::new(&stream)).map_err(error)?)?,
            );
        }
        if unsafe { FindNextStreamW(guard.0, &mut data as *mut _ as *mut _) } == 0 {
            let e = io::Error::last_os_error();
            if e.raw_os_error() != Some(38) {
                return Err(error(e));
            }
            break;
        }
    }
    Ok(result)
}
fn is_cross_device(e: &io::Error) -> bool {
    #[cfg(windows)]
    {
        e.raw_os_error() == Some(17)
    }
    #[cfg(not(windows))]
    {
        e.raw_os_error() == Some(18)
    }
}
#[cfg(windows)]
fn rename_exclusive(source: &Path, target: &Path) -> io::Result<()> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::{MoveFileExW, MOVEFILE_WRITE_THROUGH};
    let from: Vec<u16> = source.as_os_str().encode_wide().chain(Some(0)).collect();
    let to: Vec<u16> = target.as_os_str().encode_wide().chain(Some(0)).collect();
    // No REPLACE_EXISTING or COPY_ALLOWED: collision fails, cross-volume is verified separately.
    if unsafe { MoveFileExW(from.as_ptr(), to.as_ptr(), MOVEFILE_WRITE_THROUGH) } == 0 {
        Err(io::Error::last_os_error())
    } else {
        Ok(())
    }
}
#[cfg(not(windows))]
fn rename_exclusive(source: &Path, target: &Path) -> io::Result<()> {
    // Atomic no-replace publication for regular files on the same filesystem.
    fs::hard_link(source, target)?;
    fs::remove_file(source)
}

#[cfg(windows)]
fn rename_directory_exclusive(source: &Path, target: &Path) -> io::Result<()> {
    rename_exclusive(source, target)
}

#[cfg(target_os = "linux")]
fn rename_directory_exclusive(source: &Path, target: &Path) -> io::Result<()> {
    use std::{ffi::{c_char, c_int, c_uint, CString}, os::unix::ffi::OsStrExt};
    extern "C" {
        fn renameat2(old_dir: c_int, old_path: *const c_char, new_dir: c_int, new_path: *const c_char, flags: c_uint) -> c_int;
    }
    const AT_FDCWD: c_int = -100;
    const RENAME_NOREPLACE: c_uint = 1;
    let source = CString::new(source.as_os_str().as_bytes())?;
    let target = CString::new(target.as_os_str().as_bytes())?;
    // Both pointers remain valid through the atomic no-replace rename.
    if unsafe { renameat2(AT_FDCWD, source.as_ptr(), AT_FDCWD, target.as_ptr(), RENAME_NOREPLACE) } == 0 {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}

#[cfg(not(any(windows, target_os = "linux")))]
fn rename_directory_exclusive(_: &Path, _: &Path) -> io::Result<()> {
    Err(io::Error::new(io::ErrorKind::Unsupported, "폴더 이동을 지원하지 않는 플랫폼입니다."))
}

#[cfg(test)]
mod tests {
    use super::*;
    fn setup() -> (tempfile::TempDir, Workspace, Entry, Entry) {
        let dir = tempfile::tempdir().unwrap();
        fs::create_dir(dir.path().join("대상")).unwrap();
        fs::write(dir.path().join("공사_작업절차서.docx"), b"document").unwrap();
        let mut ws = Workspace::default();
        let target = ws.connect(&dir.path().join("대상")).unwrap();
        let file = ws
            .import_files(&[dir.path().join("공사_작업절차서.docx")])
            .unwrap()
            .remove(0);
        (dir, ws, file, target)
    }
    #[test]
    fn creates_one_folder_inside_the_workspace_without_overwriting() {
        let (dir, mut ws, _, root) = setup();
        let folder = ws.create_folder(&root.id, "완료 자료").unwrap().unwrap();
        assert!(Path::new(&folder.path).is_dir());
        assert_eq!(folder.name, "완료 자료");
        assert!(ws.list(&root.id, true).unwrap().entries.iter().any(|entry| entry.id == folder.id));
        assert!(ws.create_folder(&root.id, "완료 자료").is_err());
        fs::write(Path::new(&root.path).join("기존.txt"), b"keep").unwrap();
        assert!(ws.create_folder(&root.id, "기존.txt").is_err());
        assert_eq!(fs::read(Path::new(&root.path).join("기존.txt")).unwrap(), b"keep");
        for name in ["../밖", r"..\밖", "NUL.txt", "COM¹", "끝.", "끝 ", "  "] {
            assert!(ws.create_folder(&root.id, name).is_err(), "{name}");
        }
        let external = ws.connect_source(dir.path()).unwrap();
        assert!(ws.create_folder(&external.id, "범위 밖").is_err());
        assert!(!dir.path().join("범위 밖").exists());
        ws.set_installing(true);
        assert!(ws.create_folder(&root.id, "업데이트 중").is_err());
    }

    #[test]
    fn attached_source_keeps_destination_and_recovery_scope() {
        let (dir, mut ws, _file, target) = setup();
        let source = ws.connect_source(dir.path()).unwrap();
        let page = ws.list_source(&source.id, true).unwrap();
        let file = page.entries.iter().find(|e| e.kind == "file").unwrap();
        let moved = ws.move_file(&file.id, &target.id).unwrap();
        assert_eq!(fs::read(&moved.destination_path).unwrap(), b"document");
        assert!(ws.list(&target.id, true).unwrap().entries.iter().any(|e| e.name == file.name));
    }
    #[test]
    fn source_and_map_pagination_are_independent_for_same_folder() {
        let dir = tempfile::tempdir().unwrap();
        for n in 0..205 { fs::write(dir.path().join(format!("file-{n}")), b"x").unwrap(); }
        let mut ws = Workspace::default();
        let root = ws.connect(dir.path()).unwrap();
        let source = ws.connect_source(dir.path()).unwrap();
        let a = ws.list(&root.id, true).unwrap();
        let b = ws.list_source(&source.id, true).unwrap();
        assert_eq!(a.entries.len(), 100);
        assert_eq!(b.entries.len(), 100);
        let a2 = ws.list(&root.id, false).unwrap();
        let b2 = ws.list_source(&source.id, false).unwrap();
        assert_eq!(a2.entries.len(), 100);
        assert_eq!(b2.entries.len(), 100);
        assert!(a2.entries.iter().all(|e| !a.entries.iter().any(|old| old.name == e.name)));
        assert!(b2.entries.iter().all(|e| !b.entries.iter().any(|old| old.name == e.name)));
    }
    #[test]
    fn moves_without_rewriting_contents() {
        let (dir, mut ws, file, target) = setup();
        let result = ws.move_file(&file.id, &target.id).unwrap();
        assert!(!Path::new(&file.path).exists());
        assert_eq!(fs::read(result.destination_path).unwrap(), b"document");
        assert!(dir.path().exists());
    }
    #[test]
    fn collision_preserves_both_files() {
        let (_dir, mut ws, file, target) = setup();
        fs::write(Path::new(&target.path).join(&file.name), b"existing").unwrap();
        assert!(ws.move_file(&file.id, &target.id).is_err());
        assert_eq!(fs::read(&file.path).unwrap(), b"document");
        assert_eq!(
            fs::read(Path::new(&target.path).join(&file.name)).unwrap(),
            b"existing"
        );
    }
    #[test]
    fn modified_source_requires_reselection() {
        let (_dir, mut ws, file, target) = setup();
        fs::write(&file.path, b"changed document").unwrap();
        assert!(ws.move_file(&file.id, &target.id).is_err());
        assert!(!Path::new(&target.path).join(&file.name).exists());
    }
    #[test]
    fn replaced_target_requires_reselection() {
        let (_dir, mut ws, file, target) = setup();
        fs::rename(&target.path, format!("{}-old", target.path)).unwrap();
        fs::create_dir(&target.path).unwrap();
        assert!(ws.move_file(&file.id, &target.id).is_err());
        assert!(Path::new(&file.path).exists());
    }
    #[test]
    fn pending_directory_does_not_block_other_reads_and_cannot_finish_after_reconnect() {
        let dir = tempfile::tempdir().unwrap();
        let slow = dir.path().join("slow");
        let other = dir.path().join("other");
        fs::create_dir(&slow).unwrap();
        fs::create_dir(&other).unwrap();
        fs::write(other.join("report.txt"), "report").unwrap();
        let workspace = std::sync::Mutex::new(Workspace::default());
        let slow_id = workspace.lock().unwrap().connect(&slow).unwrap().id;
        let other_id = workspace.lock().unwrap().connect_source(&other).unwrap().id;
        let pending = workspace.lock().unwrap().begin_directory_read(slow_id.clone(), true, false).unwrap();
        assert!(workspace.lock().unwrap().begin_directory_read(slow_id, false, false).is_err());
        let independent = workspace.lock().unwrap().begin_directory_read(other_id, true, false).unwrap();
        assert_eq!(independent.run(&workspace).unwrap().entries[0].name, "report.txt");
        workspace.lock().unwrap().connect(&slow).unwrap();
        assert!(pending.run(&workspace).is_err());
    }

    #[test]
    fn listing_is_bounded_and_continues() {
        let dir = tempfile::tempdir().unwrap();
        for n in 0..205 {
            fs::write(dir.path().join(format!("{n}.txt")), b"").unwrap();
        }
        let mut ws = Workspace::default();
        let root = ws.connect(dir.path()).unwrap();
        let first = ws.list(&root.id, true).unwrap();
        assert_eq!(first.entries.len(), 100);
        assert!(!first.done);
        let second = ws.list(&root.id, false).unwrap();
        assert_eq!(second.entries.len(), 100);
        let last = ws.list(&root.id, false).unwrap();
        assert_eq!(last.entries.len(), 5);
        assert!(last.done);
    }
    #[test]
    fn verified_copy_keeps_source_until_complete() {
        let (_dir, ws, file, target) = setup();
        let destination = Path::new(&target.path).join(&file.name);
        ws.copy_verified(&file.id, &target.id, Path::new(&file.path), &destination)
            .unwrap();
        assert!(!Path::new(&file.path).exists());
        assert_eq!(fs::read(destination).unwrap(), b"document");
    }
    #[cfg(unix)]
    #[test]
    fn symlink_is_not_imported() {
        let (dir, mut ws, file, _) = setup();
        let link = dir.path().join("link");
        std::os::unix::fs::symlink(&file.path, &link).unwrap();
        assert!(ws.import_files(&[link]).is_err());
    }
    #[test]
    fn same_folder_is_rejected() {
        let (dir, mut ws, _file, _) = setup();
        let root = ws.connect(dir.path()).unwrap();
        let file = ws
            .import_files(&[dir.path().join("공사_작업절차서.docx")])
            .unwrap()
            .remove(0);
        assert!(ws.move_file(&file.id, &root.id).is_err());
        assert_eq!(fs::read(&file.path).unwrap(), b"document");
    }
    #[test]
    fn executable_is_not_launched_as_a_document() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("run.cmd"), b"echo test").unwrap();
        let mut ws = Workspace::default();
        let file = ws
            .import_files(&[dir.path().join("run.cmd")])
            .unwrap()
            .remove(0);
        assert!(ws.openable(&file.id, false).is_err());
    }
    #[test]
    fn copy_collision_never_overwrites_or_deletes() {
        let (_dir, ws, file, target) = setup();
        let destination = Path::new(&target.path).join(&file.name);
        fs::write(&destination, b"existing").unwrap();
        assert!(ws
            .copy_verified(&file.id, &target.id, Path::new(&file.path), &destination)
            .is_err());
        assert_eq!(fs::read(&file.path).unwrap(), b"document");
        assert_eq!(fs::read(destination).unwrap(), b"existing");
    }
    #[test]
    fn first_page_does_not_descend_into_subfolders() {
        let dir = tempfile::tempdir().unwrap();
        let deep = dir.path().join("깊은폴더");
        fs::create_dir(&deep).unwrap();
        for n in 0..1000 {
            fs::write(deep.join(format!("{n}.txt")), b"").unwrap();
        }
        let mut ws = Workspace::default();
        let root = ws.connect(dir.path()).unwrap();
        let start = std::time::Instant::now();
        let page = ws.list(&root.id, true).unwrap();
        assert_eq!(page.entries.len(), 1);
        assert_eq!(ws.tracked.len(), 2);
        eprintln!(
            "root listing with 1,000 nested files: {:?}; nested files read: 0",
            start.elapsed()
        );
    }
    #[test]
    fn directory_id_survives_content_changes_during_a_batch() {
        let (dir, mut ws, file, target) = setup();
        // Directory timestamps change as files arrive; queued targets must retain their IDs.
        ws.move_file(&file.id, &target.id).unwrap();
        let after = ws.track(Path::new(&target.path)).unwrap();
        assert_eq!(after.id, target.id);
        let second_path = dir.path().join("second.txt");
        fs::write(&second_path, b"second").unwrap();
        let second = ws.import_files(&[second_path]).unwrap().remove(0);
        ws.move_file(&second.id, &target.id).unwrap();
        assert!(Path::new(&target.path).join("second.txt").exists());
    }
    #[cfg(windows)]
    #[test]
    fn cross_volume_copy_preserves_windows_alternate_streams() {
        let (_dir, mut ws, file, target) = setup();
        fs::write(
            format!("{}:Zone.Identifier", file.path),
            b"[ZoneTransfer]\r\nZoneId=3\r\n",
        )
        .unwrap();
        let file = ws
            .import_files(&[PathBuf::from(&file.path)])
            .unwrap()
            .remove(0);
        let destination = Path::new(&target.path).join(&file.name);
        ws.copy_verified(&file.id, &target.id, Path::new(&file.path), &destination)
            .unwrap();
        assert_eq!(
            fs::read(format!("{}:Zone.Identifier", destination.to_string_lossy())).unwrap(),
            b"[ZoneTransfer]\r\nZoneId=3\r\n"
        );
        assert!(!Path::new(&file.path).exists());
    }
    #[test]
    fn update_installation_blocks_new_file_moves() {
        let (_dir, mut ws, file, target) = setup();
        ws.set_installing(true);
        assert!(ws.move_file(&file.id, &target.id).is_err());
        assert!(Path::new(&file.path).exists());
        ws.set_installing(false);
        assert!(ws.move_file(&file.id, &target.id).is_ok());
    }
}
