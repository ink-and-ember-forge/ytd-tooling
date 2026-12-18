// Parses markup in the browser into an element holding it, the shape the core modules ask for.
export const parseHtml = (html) => new DOMParser().parseFromString(`<!doctype html><html><body><div id="r">${html}</div></body></html>`, "text/html").getElementById("r");
