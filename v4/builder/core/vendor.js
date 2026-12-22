// The libraries a page loads besides the central CSS and JS. Pinned, with integrity hashes. Change a version here and update its hash;
// `node v4/scripts/check.mjs --online` says if a hash is wrong, and test/builder-core.test.js checks the test pages use these same values.
export const VENDOR = {
  bootstrapCss: { url: "https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css", integrity: "sha384-T3c6CoIi6uLrA9TneNEoa7RxnatzjcDSCmG1MXxSR1GAsXEV/Dwwykc2MPK8M2HN" },
  fontAwesomeCss: { url: "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/7.0.1/css/all.min.css", integrity: "sha512-2SwdPD6INVrV/lHTZbO2nodKhrnDdJK9/kg2XD1r9uGqPo1cUbujc+IYdlYdEErWNu69gVcYgdxlmVmzTWnetw==", referrerpolicy: "no-referrer" },
  bootstrapJs: { url: "https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/js/bootstrap.bundle.min.js", integrity: "sha384-C6RzsynM9kWDrMNeT87bh95OGNyZPhcTNXj1NW7RuBCsyN/o0jlpcV8Qyq46cDfL" },
};

export const REPO = "ink-and-ember-forge/ytd-tooling";
