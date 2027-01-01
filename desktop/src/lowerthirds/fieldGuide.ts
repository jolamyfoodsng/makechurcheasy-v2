import i18n from "../i18n";
/**
 * fieldGuide.ts
 *
 * Plain-language headings and hints for the text boxes of a lower-third or
 * broadcast graphic. Many designs only name their boxes "Label 1", "Small name",
 * "Title" and so on, which does not tell anyone what to type. This gives every
 * box a clear heading and a one-line example.
 */

export interface FieldGuideInput {
  key: string;
  label?: string;
  type?: string;
}

export interface FieldGuide {
  heading: string;
  hint: string;
}

function guide(heading: string, hint: string): FieldGuide {
  return { heading, hint };
}

const WRAP_NOTE = /\s*\(wraps on its own[^)]*\)/i;

/** The design's main text box. Its placeholder already says what to type, so it needs no label above it. */
export function isMainTextField(variable: FieldGuideInput): boolean {
  return WRAP_NOTE.test(variable.label ?? "");
}

export function describeField(variable: FieldGuideInput): FieldGuide {
  const key = String(variable.key || "").trim();
  const keyL = key.toLowerCase();
  const label = String(variable.label || key).replace(/\s*\(comma list\)/i, "").replace(WRAP_NOTE, "").trim() || key;
  const labelL = label.toLowerCase();

  // Item rows on giving / information graphics: "Item 2 – label", "Item 2 – detail"
  const item = /^item (\d+)\s*[–-]\s*(label|detail|icon|line 1|line 2)$/i.exec(label);
  if (item) {
    const n = item[1];
    const part = item[2].toLowerCase();
    if (part === "label") return guide(i18n.t("ui.itemName", { n }), i18n.t("ui.aShortNameForThisItemSuch"));
    if (part === "detail") return guide(i18n.t("ui.itemDetail", { n }), i18n.t("ui.theDetailThatGoesWithItSuch"));
    if (part === "line 1") return guide(i18n.t("ui.itemFirstLine", { n }), i18n.t("ui.theFirstLineOfTextForThis"));
    if (part === "line 2") return guide(i18n.t("ui.itemSecondLine", { n }), i18n.t("ui.theSecondLineShownUnderTheFirst"));
    return guide(i18n.t("ui.itemIcon", { n }), i18n.t("ui.theIconShownNextToThisItem"));
  }

  // Boxes that are only numbered or vaguely named
  if (/^label (1|line 1)$/i.test(label)) {
    return guide(i18n.t("ui.smallLine1"), i18n.t("ui.aShortLineOfSmallTextBeside"));
  }
  if (/^label (2|line 2)$/i.test(label)) {
    return guide(i18n.t("ui.smallLine2"), i18n.t("ui.aSecondShortLineOfSmallText"));
  }
  if (labelL === "label") {
    return guide(i18n.t("ui.smallLabel"), i18n.t("ui.aShortLabelShownWithTheName"));
  }
  if (labelL === "small name") {
    return guide(i18n.t("ui.smallNameFirstName"), i18n.t("ui.theSmallerPartOfTheNameUsually"));
  }
  if (labelL === "big name") {
    return guide(i18n.t("ui.bigNameLastName"), i18n.t("ui.theLargerPartOfTheNameUsually"));
  }

  // By what the box is for
  if (keyL === "firstname") {
    if (/full name/i.test(label)) return guide(label, i18n.t("ui.theSpeakerSFullNameSuchAs"));
    return guide(label, i18n.t("ui.theFirstOrSmallerPartOfThe"));
  }
  if (keyL === "lastname") {
    return guide(label, i18n.t("ui.theLastOrLargerPartOfThe"));
  }
  if (["name", "fullname", "speakername", "pastorname", "ministername"].includes(keyL)) {
    return guide(label, i18n.t("ui.theSpeakerSNameSuchAsPastor"));
  }
  if (keyL === "organization" || keyL === "church" || keyL === "churchname") {
    return guide(/^church/i.test(label) ? label : i18n.t("ui.churchName"), i18n.t("ui.yourChurchSName"));
  }
  if (keyL === "title" || keyL === "role" || keyL === "position") {
    if (/main text/i.test(label)) return guide(i18n.t("ui.mainText2"), i18n.t("ui.theMainLineOfTextOnThe"));
    if (/button/i.test(label)) return guide(i18n.t("ui.buttonText"), i18n.t("ui.theWordsOnTheButtonSuchAs"));
    if (/^tag$/i.test(label)) return guide("Tag", i18n.t("ui.aShortTagSuchAsLiveOr"));
    if (/top line|bottom line/i.test(label)) return guide(label, i18n.t("ui.aLineOfTextOnTheGraphic"));
    return guide(i18n.t("ui.titleOrRole"), i18n.t("ui.theSpeakerSRoleSuchAsSenior"));
  }
  if (keyL === "heading") return guide("Heading", i18n.t("ui.theHeadlineSuchAsWaysToGive"));
  if (keyL === "subtitle" || keyL === "sub") {
    if (/button/i.test(label)) return guide(i18n.t("ui.buttonText"), i18n.t("ui.theWordsOnTheButtonSuchAs"));
    return guide(label, i18n.t("ui.aSmallerLineOfTextUnderThe"));
  }
  if (keyL === "info") return guide(label, i18n.t("ui.aLineOfDetailsSuchAsService"));
  if (keyL === "web") return guide(label, i18n.t("ui.yourWebsiteSuchAsWwwYourchurchCom"));
  if (keyL === "pre") return guide(label, i18n.t("ui.theWordsBeforeTheWebsiteSuchAs"));
  if (keyL === "phone") return guide(label, i18n.t("ui.aPhoneNumberPeopleCanCall"));
  if (keyL === "media") return guide(label, i18n.t("ui.yourSocialMediaHandleSuchAsYourchurch"));
  if (keyL === "socials") return guide(label, i18n.t("ui.tapTheIconsToShowTheyAppear"));

  // Stream graphics (Day Badge, Partnership + QR, News Ticker Bar, Live Bug)
  if (keyL === "daytext") return guide(i18n.t("ui.dayTag"), i18n.t("ui.theShortTagOnTheLeftSuch"));
  if (keyL === "datetext") return guide("Date", i18n.t("ui.theDateShownBesideTheTagSuch"));
  if (keyL === "ptlabel") return guide("Heading", i18n.t("ui.theHeadingAboveTheLinkSuchAs"));
  if (keyL === "link" && /scan code/i.test(label)) return guide("Link", i18n.t("ui.typeYourWebsiteAddressItIsShown"));
  if (keyL === "note") return guide(i18n.t("ui.smallLine"), i18n.t("ui.aSmallLineUnderTheLinkSuch"));
  if (keyL === "tickerlabel") return guide("Label", i18n.t("ui.theTabOnTheLeftOfThe"));
  if (keyL === "tickeritems") return guide("Messages", i18n.t("ui.oneMessagePerLineTheyScrollAcross"));
  if (keyL === "livetext") return guide(i18n.t("ui.livePillText"), i18n.t("ui.theWordsInTheColouredPillUsually"));
  if (keyL === "hashtag") return guide("Hashtag", i18n.t("ui.yourHashtagSuchAsSundayserviceLeaveEmpty"));

  return guide(label, "");
}
