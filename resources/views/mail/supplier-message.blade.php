{{-- Admin notice to suppliers (WP-2.7a). Plain text only: escaped, line breaks kept, never Markdown. --}}
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>{{ $subject }}</title></head>
<body style="margin:0;padding:24px;background:#ffffff;color:#20231D;font-family:'Source Sans 3',Arial,sans-serif;font-size:16px;line-height:1.5;">
    <p style="margin:0 0 16px;font-weight:600;">Hello from foreventsPh</p>
    @foreach ($paragraphs as $paragraph)
        <p style="margin:0 0 16px;">{!! nl2br(e($paragraph)) !!}</p>
    @endforeach
    <p style="margin:24px 0 0;">The foreventsPh team</p>
</body>
</html>
