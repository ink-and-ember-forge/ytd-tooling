// "Suggest an improvement" in the header of the page builder and the footer editor. The button, its lightbox
// and the ClickUp form's address are the ones version 3 uses (src/ui/feedback.js): change the form there.
import { initFeedback } from "../../../src/ui/feedback.js";

initFeedback();
document.querySelector(".topbar-actions").append(document.querySelector(".feedback-btn"));
