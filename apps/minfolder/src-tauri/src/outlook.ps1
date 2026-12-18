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
        'defaults' {
            $result = @(foreach ($kind in @(6, 5)) {
                $folder = $session.GetDefaultFolder($kind)
                @{ entryId = $folder.EntryID; storeId = $folder.StoreID; name = $folder.FolderPath }
            })
        }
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
            $sent = $false
            try { $sent = $folder.EntryID -eq $folder.Store.GetDefaultFolder(5).EntryID } catch {}
            $sortField = if ($sent) { '[SentOn]' } else { '[ReceivedTime]' }
            $hasBoundary = $null -ne $request.before
            if ($hasBoundary) {
                $boundary = [DateTimeOffset]::FromUnixTimeSeconds([long]$request.before).UtcDateTime
                # Outlook date restrictions have minute precision. Keep the whole
                # boundary minute and skip previously returned IDs at the exact second.
                $end = $boundary.Date.AddHours($boundary.Hour).AddMinutes($boundary.Minute + 1)
                $property = if ($sent) { '0x00390040' } else { '0x0E060040' }
                $uri = "http://schemas.microsoft.com/mapi/proptag/$property"
                $stamp = $end.ToString('yyyy-MM-dd HH:mm', [Globalization.CultureInfo]::InvariantCulture)
                $filter = '@SQL="' + $uri + '" < ' + "'" + $stamp + "'"
                $table = $folder.GetTable($filter)
            } else {
                $table = $folder.GetTable()
            }
            if (-not ($table.Columns | Where-Object { $_.Name -eq $sortField.Trim('[', ']') })) {
                $null = $table.Columns.Add($sortField.Trim('[', ']'))
            }
            $table.Sort($sortField, $true)
            $offset = [int]$request.offset
            $ties = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
            if ($hasBoundary) {
                foreach ($id in $request.ties) { $null = $ties.Add($id) }
            } elseif ($request.anchor) {
                # A cursor saved by an older MinFolder version has no timestamp.
                $found = $false
                while (-not $table.EndOfTable) {
                    if ($table.GetNextRow().Item('EntryID') -eq $request.anchor) { $found = $true; break }
                }
                if (-not $found) { $table.MoveToStart(); $offset = 0 }
            } else {
                for ($n = 0; $n -lt $offset -and -not $table.EndOfTable; $n++) { $null = $table.GetNextRow() }
            }
            $anchor = $null
            $before = $request.before
            $nextTies = [Collections.Generic.HashSet[string]]::new($ties, [StringComparer]::OrdinalIgnoreCase)
            $i = 0
            $messages = @(
                while ($i -lt 100 -and -not $table.EndOfTable) {
                    $row = $table.GetNextRow()
                    $id = [string]$row.Item('EntryID')
                    $rowDate = $row.Item($sortField.Trim('[', ']'))
                    $second = if ($null -ne $rowDate) {
                        $utc = ([datetime]$rowDate).ToUniversalTime()
                        ([DateTimeOffset]$utc).ToUnixTimeSeconds()
                    } else { $null }
                    if ($hasBoundary -and ($second -gt $request.before -or ($second -eq $request.before -and $ties.Contains($id)))) { continue }
                    if ($before -ne $second) { $nextTies.Clear() }
                    $before = $second
                    $null = $nextTies.Add($id)
                    $anchor = $id
                    $i++
                    $mail = $session.GetItemFromID($anchor, $folder.StoreID)
                    if ($mail.Class -ne 43) { continue }
                    $sender = $null
                    $attachments = $null
                    try { $sender = [string]$mail.SenderEmailAddress } catch {}
                    try {
                        $attachments = @(
                            foreach ($attachment in $mail.Attachments) { [string]$attachment.FileName }
                        )
                    } catch {}
                    $conversation = $null
                    $recipients = @()
                    try { $conversation = [string]$mail.ConversationID } catch {}
                    try { $recipients = @(foreach ($r in $mail.Recipients) { [string]$r.Address }) } catch {}
                    $date = if ($sent) { $mail.SentOn } else { $mail.ReceivedTime }
                    @{
                        conversationId = $conversation
                        recipients = $recipients
                        sent = $sent
                        entryId = $mail.EntryID
                        subject = [string]$mail.Subject
                        sender = $sender
                        received = ([datetime]$date).ToUniversalTime().ToString('o')
                        attachments = $attachments
                    }
                }
            )
            $result = @{ messages = $messages; anchor = $anchor; before = $before; ties = @($nextTies); nextOffset = ($offset + $i); limited = -not $table.EndOfTable }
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
