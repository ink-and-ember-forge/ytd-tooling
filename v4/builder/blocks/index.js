// The block registry. `placement: "content"` blocks are offered in the library; "internal" ones only exist inside another block.
import text from "./text.js";
import section from "./section.js";
import heroText from "./hero-text.js";
import mediaText from "./media-text.js";
import { accordion, accordionItem } from "./accordion.js";
import resourceCards from "./resource-cards.js";
import buttons from "./buttons.js";
import { actionList, actionItem } from "./action-list.js";
import navCards from "./nav-cards.js";
import navTiles from "./nav-tiles.js";
import compass from "./compass.js";
import video from "./video.js";
import references from "./references.js";
import table from "./table.js";
import quotes from "./quotes.js";
import iconTabs from "./icon-tabs.js";
import infoCards from "./info-cards.js";
import imageText from "./image-text.js";
import html from "./html.js";
import pathway from "./pathway.js";
import { HUB_BLOCKS } from "./hub.js";
import { PROGRAMME_BLOCKS } from "./programme.js";
import { HOME_BLOCKS } from "./home.js";
import { ROLE_BLOCKS } from "./roles.js";

// The order is the order the importer tries blocks in: the most specific first.
export const BLOCK_LIST = [section, heroText, mediaText, accordion, accordionItem, navCards, navTiles, infoCards, compass, references, video, table, quotes, iconTabs, resourceCards, actionList, actionItem, buttons, imageText, text, html, ...PROGRAMME_BLOCKS, ...HUB_BLOCKS, pathway, ...HOME_BLOCKS, ...ROLE_BLOCKS];
export const BLOCKS = Object.fromEntries(BLOCK_LIST.map((b) => [b.id, b]));
export const LIBRARY = BLOCK_LIST.filter((b) => b.placement === "content");
