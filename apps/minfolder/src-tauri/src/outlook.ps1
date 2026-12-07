$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$stage = 'profile'
try {
    $request = [Console]::In.ReadToEnd() | ConvertFrom-Json
    $outlook = New-Object -ComObject Outlook.Application
    $session = $outlook.GetNamespace('MAPI')
    $stage = $request.action
    switch ($request.action) {
        'pick' {
            $folder = $session.PickFolder()
            $result = $null
            if ($null -ne $folder) {
                if ($folder.DefaultItemType -ne 0) { throw 'Not a mail folder' }
                $result = @{ entryId = $folder.EntryID; storeId = $folder.StoreID; name = $folder.FolderPath }
            }
        }
        'list' {
            $folder = $session.GetFolderFromID($request.entryId, $request.storeId)
            $table = $folder.GetTable()
            $table.Sort('[ReceivedTime]', $true)
            $messages = @(
                for ($i = 0; $i -lt 100 -and -not $table.EndOfTable; $i++) {
                    $row = $table.GetNextRow()
                    $mail = $session.GetItemFromID($row.Item('EntryID'), $folder.StoreID)
                    if ($mail.Class -ne 43) { continue }
                    $sender = $null
                    $attachments = $null
                    try { $sender = [string]$mail.SenderEmailAddress } catch {}
                    try {
                        $attachments = @(
                            foreach ($attachment in $mail.Attachments) { [string]$attachment.FileName }
                        )
                    } catch {}
                    @{
                        entryId = $mail.EntryID
                        subject = [string]$mail.Subject
                        sender = $sender
                        received = ([datetime]$mail.ReceivedTime).ToUniversalTime().ToString('o')
                        attachments = $attachments
                    }
                }
            )
            $result = @{ messages = $messages; limited = -not $table.EndOfTable }
        }
        'open' {
            $mail = $session.GetItemFromID($request.entryId, $request.storeId)
            if ($mail.Class -ne 43) { throw 'Not a mail item' }
            $mail.Display($false)
            $result = $null
        }
    }
    [Console]::WriteLine((ConvertTo-Json -InputObject @{ result = $result } -Depth 6 -Compress))
} catch {
    [Console]::WriteLine((ConvertTo-Json -InputObject @{ error = $stage } -Compress))
}
