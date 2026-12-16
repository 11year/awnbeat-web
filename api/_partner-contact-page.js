module.exports = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Partner contact information · Awnbeat</title>
<link rel="icon" href="/awnbeat-logo-mark.png">
<link rel="stylesheet" href="/assets/partner-contact/form.css">
<script defer src="/assets/partner-contact/form.js"></script>
</head>
<body>
<header><img src="/awnbeat-logo-mark.png" width="42" height="42" alt="">Awnbeat</header>
<main>
<form method="post" action="/contact">
<div><h1>Partner contact information</h1>
<p>Who should receive proposals for your organization?</p></div>
<label>Organization<input name="organization" required maxlength="160" autocomplete="organization" placeholder="Community or organization name"></label>
<div class="pair">
<label>Full name<input name="name" required maxlength="100" autocomplete="name" placeholder="First and last name"></label>
<label>Role <span>Optional</span><input name="role" maxlength="80" autocomplete="organization-title" placeholder="Organizer, coach, director…"></label>
</div>
<label>Proposal email<input name="email" required maxlength="254" type="email" autocomplete="email" placeholder="you@organization.com"></label>
<label>Phone <span>Optional</span><input name="phone" type="tel" autocomplete="tel" maxlength="32" placeholder="(000) 000-0000"></label>
<label hidden>Leave blank<input tabindex="-1" name="website" autocomplete="off"></label>
<div role="alert" hidden></div>
<noscript>Enable JavaScript to send your contact information.</noscript>
<button disabled type="submit"><span>Submit contact</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></button>
<small><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="12" rx="2"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 5v2"/></svg>Your information stays private.</small>
</form>
<section hidden>
<div class="welcome"><h1>Awnbeat Partner Portal</h1>
<img src="/awnbeat-logo-mark.png" width="204" height="204" alt="">
<p>Review proposals, track earnings, and manage requests for your community.</p></div>
<div class="message"><span role="status">✓ &nbsp;Contact received</span>
<h2 tabindex="-1">Portal access coming soon</h2>
<p>You’ll always receive email notifications about new proposals and important updates at the address you provided.</p>
<p>Use the link in each proposal email to respond without signing in.</p></div>
</section>
</main></body></html>`;
