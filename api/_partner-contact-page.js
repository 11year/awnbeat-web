const socialPlatforms = ["Facebook", "Instagram", "TikTok", "Meetup", "Other"];

exports.socialPlatforms = socialPlatforms;
exports.gate = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Partner contact information · Awnbeat</title>
<link rel="icon" href="/assets/partner-contact/awnbeat-logo.png">
<link rel="stylesheet" href="/assets/typography.css">
<link rel="stylesheet" href="/brands/partner-theme.css">
<link rel="stylesheet" href="/assets/partner-contact/form.css?v=8">
<link rel="stylesheet" href="/assets/wordmark.css">
<script defer src="/assets/partner-contact/form.js?v=7"></script>
</head>
<body class="partner-theme">
<div class="partner-atmosphere" aria-hidden="true"></div>
<header class="contact-brand">
  <a class="awnbeat-wordmark" href="https://awnbeat.com/" aria-label="Awnbeat home"><img src="/partners/black-logo.png" width="52" height="52" alt="">Awnbeat</a>
</header>
<main>
<form class="partner-glass partner-ring" method="post" action="/contact">
<div class="fields">
<h1>Partner contact form</h1>
<p>Enter the passcode you received from Awnbeat.</p>
<label>Partner passcode<input name="passcode" type="password" required maxlength="128" autocomplete="off"></label>
</div>
<div role="alert" hidden></div>
<noscript>Enable JavaScript to send your contact information.</noscript>
<button class="partner-primary partner-ring" disabled type="submit"><span>Open form</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></button>
<small><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="12" rx="2"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 5v2"/></svg><span>Need the passcode? Contact your Awnbeat representative.</span></small>
</form>
<section class="partner-glass partner-ring" hidden>
<div class="welcome partner-welcome"><h1>Awnbeat Partner Portal</h1>
<img src="/assets/partner-contact/awnbeat-logo.png" width="204" height="204" alt="">
<p>Review proposals, track earnings, and manage requests for your community.</p></div>
<div class="message"><span role="status">✓ &nbsp;Contact received</span>
<h2 tabindex="-1">Your partner dashboard</h2>
<p>Use the private access code from Awnbeat to sign in.</p>
<p>You can respond to proposals using the private link in each notification.</p></div>
</section>
</main></body></html>`;

exports.fields = `<h1>Partner contact information</h1>
<label>Organization<input name="organization" required maxlength="160" autocomplete="organization" placeholder="Community or organization name"></label>
<label>Full name<input name="name" required maxlength="100" autocomplete="name" placeholder="First and last name"></label>
<label>Email<input name="email" required maxlength="254" type="email" autocomplete="email" placeholder="you@organization.com"></label>
<div>
<label>Phone <span>(Optional)</span><input name="phone" type="tel" autocomplete="tel" maxlength="32" placeholder="(000) 000-0000" aria-describedby="phone-hint"></label>
<p id="phone-hint"><small>Enter a mobile number if you’d like proposal notifications by text message (SMS) as well as email.</small></p>
</div>
<fieldset class="form-group">
<legend>Social media</legend>
<div class="social-fields">
<label>Platform<select name="social_platform" required>
<option value="" disabled selected>Select a platform</option>
${socialPlatforms.map((platform) => '<option>' + platform + '</option>').join("")}
</select></label>
<div>
<label for="social-profile">Profile link</label>
<input id="social-profile" name="social_url" type="url" required maxlength="2048" pattern="[hH][tT][tT][pP][sS]?://.+" placeholder="https://…" autocapitalize="none" spellcheck="false">
</div>
</div>
</fieldset>
<fieldset class="form-group">
<legend>Shipping address</legend>
<fieldset class="shipping-fields" aria-label="Product delivery address">
<label>Recipient<input name="shipping_recipient" required maxlength="100" autocomplete="section-products shipping name"></label>
<label>Street address<input name="shipping_line1" required maxlength="160" autocomplete="section-products shipping address-line1"></label>
<label>Apartment, suite or unit <span>(Optional)</span><input name="shipping_line2" maxlength="160" autocomplete="section-products shipping address-line2"></label>
<label>City<input name="shipping_city" required maxlength="100" autocomplete="section-products shipping address-level2"></label>
<label>State or province <span hidden>(Optional)</span><input name="shipping_region" required maxlength="100" autocomplete="section-products shipping address-level1"></label>
<label>ZIP or postal code <span hidden>(Optional)</span><input name="shipping_postal_code" required maxlength="24" autocomplete="section-products shipping postal-code"></label>
<label>Country<input name="shipping_country" value="United States" required maxlength="80" autocomplete="section-products shipping country-name"></label>
</fieldset>
</fieldset>
<label hidden>Leave blank<input tabindex="-1" name="website" autocomplete="off"></label>`;
