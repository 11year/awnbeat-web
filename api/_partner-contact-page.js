const socialPlatforms = ["Facebook", "Instagram", "TikTok", "Meetup", "Other"];

exports.socialPlatforms = socialPlatforms;
exports.gate = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Partner contact information · Awnbeat</title>
<link rel="icon" href="/awnbeat-logo-mark.png">
<link rel="stylesheet" href="/brands/partner-theme.css">
<link rel="stylesheet" href="/assets/partner-contact/form.css?v=4">
<link rel="stylesheet" href="/assets/wordmark.css">
<script defer src="/assets/partner-contact/form.js?v=5"></script>
</head>
<body class="partner-theme">
<div class="partner-atmosphere" aria-hidden="true"></div>
<header class="partner-brand-bar partner-glass partner-ring">
  <a class="awnbeat-wordmark" href="https://awnbeat.com/" aria-label="Awnbeat home"><img src="/awnbeat-logo-mark.png" width="53" height="53" alt="">Awnbeat</a>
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
<img src="/awnbeat-logo-mark.png" width="204" height="204" alt="">
<p>Review proposals, track earnings, and manage requests for your community.</p></div>
<div class="message"><span role="status">✓ &nbsp;Contact received</span>
<h2 tabindex="-1">Portal access coming soon</h2>
<p>You’ll always receive email notifications about new proposals and important updates at the address you provided.</p>
<p>Use the link in each proposal email to respond without signing in.</p></div>
</section>
</main></body></html>`;

exports.fields = `<h1>Partner contact information</h1>
<label>Organization<input name="organization" required maxlength="160" autocomplete="organization" placeholder="Community or organization name"></label>
<label>Full name<input name="name" required maxlength="100" autocomplete="name" placeholder="First and last name"></label>
<label>Email<input name="email" required maxlength="254" type="email" autocomplete="email" placeholder="you@organization.com"></label>
<label>Phone <span>(Optional)</span><input name="phone" type="tel" autocomplete="tel" maxlength="32" placeholder="(000) 000-0000"></label>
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
<legend>Group information</legend>
<div class="social-fields">
<label>Average group size <span id="group-size-help" aria-hidden="true">Typical number of people at a meetup</span><input name="average_group_size" type="number" required min="1" max="1000000" step="1" aria-describedby="group-size-help"></label>
<label>Active members <span>(Optional)</span><input name="active_members" type="number" min="1" max="1000000" step="1"></label>
<label>Main activities <span>(Optional)</span><input name="activities" maxlength="160" placeholder="Running, cycling, pickleball"></label>
<label>Primary location <span>(Optional)</span><input name="location" maxlength="120" placeholder="City or area"></label>
<label>Meetup frequency <span>(Optional)</span><input name="meetup_frequency" maxlength="80" placeholder="Weekly, twice a month"></label>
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
<fieldset class="form-group">
<legend>ACH payouts (Optional)</legend>
<label class="with-checkbox"><input name="ach_requested" type="checkbox"> <strong>I agree to set up ACH payouts</strong></label>
<p>You can submit now and set up ACH through Stripe in the partner portal after approval.</p>
</fieldset>
<label hidden>Leave blank<input tabindex="-1" name="website" autocomplete="off"></label>`;
