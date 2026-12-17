import { useModalFocus } from "../utils/useModalFocus";
import React, { useState, useRef, useEffect } from "react";
import { Project } from "../types";
import { exportToJson, parseImportJson } from "../utils/storage";
import { contentChanges } from "../utils/contentDraft";
import { INITIAL_PROJECTS } from "../data/initialData";
import { X, Download, Upload, RefreshCw } from "lucide-react";

const receiptKey = "minlab_editor_export_v1";
async function fingerprint(bytes: Uint8Array<ArrayBuffer>) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

const sizeLabel = (bytes: number) => bytes >= 1_000_000_000
  ? (bytes / 1_000_000_000).toFixed(2) + " GB"
  : (bytes / 1_000_000).toFixed(2) + " MB";

function BackupStatus({projects, requested}: {projects: Project[]; requested: number}) {
  const [space, setSpace] = useState<StorageEstimate>();
  const [status, setStatus] = useState("백업 요청 이력을 확인하고 있어요.");
  const bytes = React.useMemo(() => new TextEncoder().encode(JSON.stringify(projects, null, 2)), [projects]);
  useEffect(() => {
    let active = true;
    navigator.storage?.estimate?.().then(value => {
      if (active) setSpace(value);
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  useEffect(() => {
    let active = true;
    async function check() {
      try {
        const receipt = JSON.parse(localStorage.getItem(receiptKey) || "null");
        const hash = await fingerprint(bytes);
        if (!active) return;
        setStatus(!receipt ? "이 브라우저에 편집본 백업 요청 이력이 없어요." :
          new Date(receipt.time).toLocaleString("ko-KR") + " 백업 요청 · " +
          (hash === receipt.hash ? "현재 편집본과 일치" : "편집본이 달라졌어요. 다시 백업하세요."));
      } catch {
        if (active) setStatus("백업 이력을 확인할 수 없어요. 파일을 직접 확인하세요.");
      }
    }
    void check();
    return () => { active = false; };
  }, [bytes, requested]);
  const usage = space?.usage, quota = space?.quota;
  return (
    <section className="rounded-lg border border-line p-3 space-y-1 leading-relaxed" aria-label="저장 공간과 백업 상태">
      <strong>편집본 JSON {sizeLabel(bytes.byteLength)}</strong>
      {usage != null && quota ? <>
        <p>이 사이트와 같은 출처의 브라우저 저장 공간 추정치 {sizeLabel(usage)} / {sizeLabel(quota)}</p>
        <meter className="w-full" value={usage} max={quota} aria-label="브라우저 저장 공간 사용량" />
        {usage >= quota * 0.8 && <p role="alert">저장 공간이 부족해지고 있어요. 편집본을 파일로 보관하세요.</p>}
      </> : <p>브라우저 저장 공간 추정치를 확인할 수 없어요.</p>}
      <p role="status">{status}</p>
      <p className="text-muted">다운로드 완료 여부는 브라우저에서 확인하세요. 소개 글은 별도로 백업하세요.</p>
    </section>
  );
}

interface JsonBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: Project[];
  onRestore: (projects: Project[]) => Promise<boolean>;
  showToast: (text: string, type: "success" | "error" | "info") => void;
}

export const JsonBackupModal: React.FC<JsonBackupModalProps> = ({
  isOpen,
  onClose,
  projects,
  onRestore,
  showToast,
}) => {
  const [activeTab, setActiveTab] = useState<"export" | "import" | "reset">(
    "export",
  );
  const [checked, setChecked] = useState(false);
  const [importText, setImportText] = useState("");
  const [upload, setUpload] = useState<{name: string; text: string} | null>(null);
  const [reading, setReading] = useState(false);
  const [importStatus, setImportStatus] = useState<{
    message: string;
    isError: boolean;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [requested, setRequested] = useState(0);
  const dialogRef = useModalFocus(isOpen, onClose);
  if (!isOpen) return null;

  const requestBackup = () => {
    try {
      exportToJson(projects);
    } catch {
      showToast("백업 파일을 만들지 못했습니다. 편집본을 유지합니다.", "error");
      return false;
    }
    // Persist only a fingerprint and request time, never a second copy of the draft.
    const time = Date.now();
    void (async () => {
      try {
        const bytes = new TextEncoder().encode(JSON.stringify(projects, null, 2));
        const hash = await fingerprint(bytes);
        if (JSON.parse(localStorage.getItem(receiptKey) || "null")?.time > time) return;
        localStorage.setItem(receiptKey, JSON.stringify({time, hash}));
        setRequested(time);
      } catch { /* A restricted storage area must not block the download. */ }
    })();
    return true;
  };

  const handleDownloadBackup = () => {
    if (requestBackup()) showToast("백업 파일 다운로드를 요청했습니다.", "success");
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(projects, null, 2));
      showToast("JSON 데이터가 클립보드에 복사되었습니다.", "success");
    } catch {
      showToast(
        "클립보드에 복사하지 못했습니다. 브라우저 권한을 확인해 주세요.",
        "error",
      );
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setChecked(false);
    setReading(true);
    setUpload(null);
    setImportText("");
    setImportStatus(null);
    const reader = new FileReader();
    reader.onloadend = () => setReading(false);
    reader.onload = (event) => {
      const content = event.target?.result as string;
      // Avoid laying out several megabytes of JSON in the textarea.
      setUpload({ name: file.name, text: content });
      setChecked(false);
      const res = parseImportJson(content);
      if (res.success && res.projects) {
        setImportStatus({
          message: `${res.projects.length}개 프로젝트 데이터 확인. 변경 내용을 검토한 뒤 초안으로 복원할 수 있습니다.`,
          isError: false,
        });
      } else {
        setImportStatus({
          message: res.error || "JSON 파일 구문 분석 실패",
          isError: true,
        });
      }
      e.target.value = "";
    };
    reader.onerror = () => {
      setImportStatus({
        message: "파일을 읽지 못했습니다. 파일을 다시 선택해 주세요.",
        isError: true,
      });
      e.target.value = "";
    };
    reader.readAsText(file);
  };

  const handleApplyImport = async () => {
    if (reading) return;
    const text = upload?.text ?? importText;
    if (!text.trim()) {
      setImportStatus({
        message: "복원할 JSON 내용을 입력하거나 파일을 선택하세요.",
        isError: true,
      });
      return;
    }

    const res = parseImportJson(text);
    if (res.success && res.projects) {
      if (!checked) {
        const diff = contentChanges(projects, res.projects);
        setImportStatus({
          message: `검증 완료: 추가 ${diff.added.length}개 · 수정 ${diff.changed.length}개 · 제거 ${diff.removed.length}개. 같은 ID의 내용은 가져온 값으로 교체됩니다. 기존 개발일지 수 ${projects.reduce((n, p) => n + p.workLogs.length, 0)} → ${res.projects.reduce((n, p) => n + p.workLogs.length, 0)}. 한 번 더 누르면 백업 후 초안으로 복원합니다.`,
          isError: false,
        });
        setChecked(true);
        return;
      }
      const confirmed = window.confirm(
        `가져온 ${res.projects.length}개 프로젝트로 현재 ${projects.length}개 프로젝트를 모두 교체합니다.\n현재 데이터의 JSON 백업 파일을 먼저 만들고 초안으로 복원합니다. 계속할까요?`,
      );
      if (!confirmed) return;
      if (!requestBackup()) return;
      if (!await onRestore(res.projects)) {
        setImportStatus({
          message: "저장하지 못했습니다. 현재 데이터는 유지됩니다.",
          isError: true,
        });
        return;
      }
      showToast(
        `${res.projects.length}개 프로젝트 데이터가 복원되었습니다.`,
        "success",
      );
      onClose();
    } else {
      setImportStatus({ message: res.error || "복원 실패", isError: true });
    }
  };

  const handleResetToDefault = async () => {
    if (
      window.confirm(
        "초기 프로젝트 데이터로 되돌리시겠습니까? 현재 작성된 데이터는 덮어씌워집니다.",
      )
    ) {
      if (!requestBackup()) return;
      if (!await onRestore(INITIAL_PROJECTS)) {
        showToast("저장하지 못했습니다. 현재 데이터는 유지됩니다.", "error");
        return;
      }
      showToast("초기 데이터로 복원되었습니다.", "success");
      onClose();
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="데이터 백업 및 복원"
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/40 backdrop-blur-xs overflow-y-auto"
    >
      <div className="relative w-full max-w-lg bg-surface border border-line-strong rounded-xl shadow-2xl max-h-[88dvh] overflow-y-auto my-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-line">
          <h3 className="text-sm font-semibold text-ink">
            데이터 백업 및 복원
          </h3>
          <button
            aria-label="닫기"
            onClick={onClose}
            className="p-1 rounded text-muted hover:text-ink transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-line bg-surface-alt text-xs">
          <button
            onClick={() => setActiveTab("export")}
            className={`flex-1 py-2.5 font-medium transition-colors ${
              activeTab === "export"
                ? "text-ink border-b-2 border-accent bg-surface"
                : "text-muted hover:text-ink-secondary"
            }`}
          >
            백업 (Export)
          </button>
          <button
            onClick={() => setActiveTab("import")}
            className={`flex-1 py-2.5 font-medium transition-colors ${
              activeTab === "import"
                ? "text-ink border-b-2 border-accent bg-surface"
                : "text-muted hover:text-ink-secondary"
            }`}
          >
            복원 (Import)
          </button>
          <button
            onClick={() => setActiveTab("reset")}
            className={`flex-1 py-2.5 font-medium transition-colors ${
              activeTab === "reset"
                ? "text-ink border-b-2 border-accent bg-surface"
                : "text-muted hover:text-ink-secondary"
            }`}
          >
            초기화 (Reset)
          </button>
        </div>

        {/* Tab Body */}
        <div className="p-5 text-xs space-y-4">
          {activeTab === "export" && (
            <div className="space-y-4">
              <BackupStatus projects={projects} requested={requested} />
              <p className="text-muted leading-relaxed">
                현재 등록된{" "}
                <span className="text-ink font-medium">
                  {projects.length}개 프로젝트
                </span>
                와{" "}
                <span className="text-ink font-medium">
                  {projects.reduce(
                    (acc, p) => acc + (p.workLogs?.length || 0),
                    0,
                  )}
                  건의 개발 기록
                </span>
                이 포함된 JSON 백업 파일을 저장합니다.
              </p>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  onClick={handleDownloadBackup}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 bg-accent hover:bg-accent-hover text-white font-medium rounded-md transition-colors"
                >
                  <Download className="w-3.5 h-3.5" /> JSON 파일 다운로드
                </button>
                <button
                  onClick={handleCopyJson}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 bg-surface-alt hover:bg-line-strong text-ink-secondary font-medium rounded-md transition-colors border border-line-strong"
                >
                  클립보드 복사
                </button>
              </div>
            </div>
          )}

          {activeTab === "import" && (
            <div className="space-y-3.5">
              <div>
                <input
                  type="file"
                  disabled={reading}
                  ref={fileInputRef}
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-dashed border-line-strong hover:border-line-strong text-muted hover:text-ink transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" /> .json 파일 선택
                </button>
              </div>

              <div>
                <label className="block text-[11px] text-muted mb-1">
                  또는 JSON 텍스트 직접 입력
                </label>
                {upload && <p className="text-xs">선택한 파일 · {upload.name} (직접 입력하면 파일 선택이 해제됩니다)</p>}
                <textarea
                  disabled={reading}
                  rows={5}
                  aria-label="JSON 텍스트"
                  value={importText}
                  onChange={(e) => {
                    setUpload(null);
                    setImportText(e.target.value);
                    setChecked(false);
                    setImportStatus(null);
                  }}
                  placeholder='[ { "id": "...", "name": "...", "workLogs": [...] } ]'
                  className="w-full px-2.5 py-1.5 bg-surface-alt border border-line-strong rounded-md text-[11px] font-mono text-ink placeholder-muted focus:outline-none focus:border-accent"
                />
              </div>

              {importStatus && (
                <div
                  className={`p-2.5 rounded-md text-[11px] ${
                    importStatus.isError
                      ? "bg-rose-50 text-rose-700 border border-rose-850"
                      : "bg-emerald-50 text-emerald-700 border border-emerald-850"
                  }`}
                >
                  {importStatus.message}
                </div>
              )}

              <button
                type="button"
                disabled={reading}
                onClick={handleApplyImport}
                className="w-full py-2 bg-accent hover:bg-accent-hover text-white font-medium rounded-md transition-colors"
              >
                {checked
                  ? "백업 생성 후 복원 적용"
                  : "가져올 데이터 검증 및 변경 미리보기"}
              </button>
            </div>
          )}

          {activeTab === "reset" && (
            <div className="space-y-4">
              <p className="text-muted leading-relaxed">
                현재 브라우저에 저장된 프로젝트 데이터를 초기 상태로 되돌립니다.
                작성 중인 기록이 있다면 사전에 백업을 권장합니다.
              </p>

              <button
                type="button"
                onClick={handleResetToDefault}
                className="w-full flex items-center justify-center gap-1.5 py-2 bg-rose-600/90 hover:bg-rose-500 text-white font-medium rounded-md transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" /> 초기 데이터로 재설정
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
