#!/bin/sh
# Rebuilds samples/*.docx from samples/src/*.html by having Microsoft Word open and save
# each file, so the .docx XML (styles, numbering, tables) is what Word itself writes.
# macOS only; needs Microsoft Word. Works inside Word's sandbox container so Word needs
# no file-access grant.
set -eu
cd "$(dirname "$0")/../samples"
work="$HOME/Library/Containers/com.microsoft.Word/Data/Documents/policy-copilot-samples"
mkdir -p "$work"
for html in src/*.html; do
  name=$(basename "$html" .html)
  cp "$html" "$work/$name.html"
  osascript <<APPLESCRIPT
with timeout of 60 seconds
  tell application "Microsoft Word"
    open POSIX file "$work/$name.html"
    save as active document file name (POSIX file "$work/$name.docx" as text) file format format document
    try
      close active document saving no
    end try
  end tell
end timeout
APPLESCRIPT
  cp "$work/$name.docx" "$name.docx"
  echo "wrote samples/$name.docx"
done
rm -rf "$work"
