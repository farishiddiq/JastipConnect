# Passwordless sign-in by magic link, phone code for providers

Backlog 1.1, 1.5, 1.6. No passwords. A magic link goes to an email or a WhatsApp/SMS number; a provider confirms
their phone with a 6-digit code before publishing.

- The sign-in form answers the same way whether or not an account exists. A new account is created when its link
  is used, with the name and terms acceptance given in the request form or on the link page.
- The link opens a page with a "Lanjut masuk" button (a POST). Email apps that scan links cannot use them up.
- A buyer's unfinished request travels with the link (`login_tokens.draft`), so it reopens on any device.
- One verified phone per account: a partial unique index on `users.phone` where it is verified.
- Email is sent over SMTP; phone messages through Twilio (WhatsApp or SMS). Both cost per message in production.
  Without a provider, messages go to the dev outbox, which only the test site shows.
