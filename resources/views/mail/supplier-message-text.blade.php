foreventsPh

{!! $subject !!}

{!! implode("\n\n", $paragraphs) !!}

@isset($action)
{!! $action['label'] !!}: {!! $action['url'] !!}

@endisset
--
This is an automated email from foreventsPh. Please do not reply: replies are not read.
Need help? {!! url('/contact') !!}
