{{-- The template of every update email (WP-2.7a, WP-9.28). Text is escaped with its line breaks kept, never Markdown.
     Tables and inline styles only, and the name as text: mail apps drop style sheets and do not show SVG. --}}
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{{ $subject }}</title></head>
<body style="margin:0;padding:0;background:#ffffff;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;">
<tr><td align="center" style="padding:32px 20px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;font-family:'Source Sans 3',Arial,sans-serif;font-size:16px;line-height:1.5;color:#20231D;text-align:left;">
    <tr><td style="padding:0 0 16px;border-bottom:2px solid #0F766E;font-size:22px;font-weight:600;">forevents<span style="color:#0F766E;">Ph</span></td></tr>
    <tr><td style="padding:28px 0 12px;font-size:24px;line-height:1.3;font-weight:600;">{{ $subject }}</td></tr>
    @foreach ($paragraphs as $paragraph)
    <tr><td style="padding:0 0 16px;">{!! nl2br(e($paragraph)) !!}</td></tr>
    @endforeach
    @isset($action)
    <tr><td style="padding:8px 0 24px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#0F766E" style="border-radius:6px;">
            <a href="{{ $action['url'] }}" style="display:inline-block;padding:12px 24px;color:#ffffff;font-weight:600;text-decoration:none;">{{ $action['label'] }}</a>
        </td></tr></table>
    </td></tr>
    @endisset
    <tr><td style="padding:16px 0 0;border-top:1px solid #E5E7EB;font-size:14px;color:#5B6057;">
        This is an automated email from foreventsPh. Please do not reply: replies are not read.<br>
        Need help? <a href="{{ url('/contact') }}" style="color:#0F766E;">Open Help</a>
    </td></tr>
</table>
</td></tr>
</table>
</body>
</html>
