// Small extra check that HTML validation cannot do: the two passwords must match.
const form = document.getElementById("signup");
const pw = document.getElementById("pw");
const pw2 = document.getElementById("pw2");
const status = document.getElementById("status");

function checkMatch() {
  const mismatch = pw2.value !== "" && pw.value !== pw2.value;
  pw2.setCustomValidity(mismatch ? "Passwords do not match" : "");
  pw2.closest(".field").classList.toggle("mismatch", mismatch);
}
pw.addEventListener("input", checkMatch);
pw2.addEventListener("input", checkMatch);

form.addEventListener("submit", (e) => {
  e.preventDefault();
  checkMatch();
  if (!form.checkValidity()) {
    form.reportValidity();
    status.textContent = "Please fix the highlighted fields.";
    status.style.color = "#dc2626";
    return;
  }
  status.textContent = "Account created – welcome to DataNest! (demo only, nothing was sent)";
  status.style.color = "#16a34a";
});
