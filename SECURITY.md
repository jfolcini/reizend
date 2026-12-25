# Security

## Reporting something

Please do not open an issue for a security hole. Use **Security → Report a vulnerability** on the page of this repository on GitHub, which only the
maintainers can read. Say what you did, what happened and what you expected; a link to a page or a few lines of code are plenty. This is a hobby project
without a promised response time. Only the newest state of `main` is maintained.

## What the pages do and do not do

- **They talk to nobody.** Every page is one HTML file with everything in it. A Content-Security-Policy forbids all connections, so there is nothing to
  load, no analytics, no tracking, and no way to send anything, even if something foreign got into the page. The details are in
  [docs/tooling.md](docs/tooling.md#the-security-policy-of-the-pages).
- **What is remembered stays in the browser**: what you have solved, your settings, the deal on the table and your last answers, in localStorage and
  sessionStorage under names that begin with `reizend`. "Clean slate" in the options wipes the progress, and the browser wipes everything along with the
  data of the site.
- **What comes back from there is not trusted.** Stored progress is checked field by field before anything uses it, and an address after the `#` leads to a
  screen that exists or to the start.
- **The voice** that reads German words is the one of your browser or your system. Some browsers let a server do the speaking, and then the word goes there. That
  is outside the reach of the page; whoever minds does not tap the loudspeaker.

## Inside claude.ai

The same pages also exist as artifacts on claude.ai, and three things are different there, each only after the platform has allowed it: progress is stored in
the private storage of the person who uses the page, German words are spoken by the voice of the platform, and a question typed under "Ask Claude about
this position" is sent to Claude together with a description of the position. The host adds its own scripts and its own policy, so these copies
carry none of ours.

## How the project protects itself

Exact versions with checksums, a week of waiting before a new release comes in, no install scripts, workflows without rights, a search for secrets in
the whole history: all of it is in [docs/tooling.md](docs/tooling.md).
