// using standard node dom approach
import jsdom from "jsdom";
const { JSDOM } = jsdom;
import fs from "fs";

const html = fs.readFileSync("/tmp/out2.html", "utf8");
const dom = new JSDOM(html);
const document = dom.window.document;

// Find KCombobox inside KCompositeInput-main
const listItems = document.querySelectorAll('.KCompositeInput-main .KCombobox__options-list-item');
console.log("List items count:", listItems.length);
