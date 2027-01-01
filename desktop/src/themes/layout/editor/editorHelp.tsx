/**
 * The "?" beside every heading in the theme editor. It opens a dialog that
 * explains what that part of the editor does, in plain words.
 */

import { useTranslation } from "react-i18next";
import i18n from "../../../i18n";
import { useState } from "react";
import ModalDialog from "../../../components/ModalDialog";
import { HelpCircle } from "../../../components/icons/NativeIcons";
import "./layerEditor.css";

/**
 * The theme editor is a full-window layer at z-index 99999 (`.tc-editor`), so its
 * dialogs must sit higher than ModalDialog's default to be seen.
 */
const HELP_DIALOG_Z_INDEX = 100010;

export interface EditorHelpEntry {
  title: string;
  intro: string;
  points: { label: string; text: string }[];
  tip?: string;
}

export type EditorHelpTopic =
  | "themeLibrary"
  | "settings"
  | "mainText"
  | "reference"
  | "screenSpace"
  | "lowerThird"
  | "classicAnimation"
  | "readability"
  | "themeBackground"
  | "layers"
  | "layerText"
  | "layerBox"
  | "layerImage"
  | "layerDivider"
  | "timerDigits"
  | "timerBar"
  | "positionOnScreen"
  | "fill"
  | "layerAnimation"
  | "exactPosition"
  | "textFineTuning"
  | "shape";

export const EDITOR_HELP: Record<EditorHelpTopic, EditorHelpEntry> = {
  themeLibrary: {
    get title() { return i18n.t("ui.themeLibrary2"); },
    get intro() { return i18n.t("ui.readyMadeLooksYouCanStartFrom"); },
    points: [
      { get label() { return i18n.t("ui.myThemes"); }, get text() { return i18n.t("ui.themesYouCreatedOrCustomisedChangesYou"); } },
      { get label() { return i18n.t("ui.builtIn"); }, get text() { return i18n.t("ui.readyMadeThemesThatComeWithMakechurcheazy"); } },
      { get label() { return i18n.t("ui.fullScreenOrLowerThird"); }, get text() { return i18n.t("ui.theListShowsThemesForTheLook"); } },
      { get label() { return i18n.t("ui.search"); }, get text() { return i18n.t("ui.typePartOfANameToFind"); } },
    ],
    get tip() { return i18n.t("ui.everyThemeYouKeepShowsUpIn"); },
  },
  settings: {
    get title() { return i18n.t("ui.settings2"); },
    get intro() { return i18n.t("ui.everythingThatChangesHowThisThemeLooks"); },
    points: [
      { get label() { return i18n.t("ui.tabs"); }, get text() { return i18n.t("ui.textBackgroundPositionAndEffectsGroupThe"); } },
      { get label() { return i18n.t("ui.fullScreenOrLowerThird"); }, get text() { return i18n.t("ui.theBadgeShowsWhichLookYouAre"); } },
      { get label() { return i18n.t("ui.reset"); }, get text() { return i18n.t("ui.putsThisLookBackToHowIt"); } },
    ],
  },
  mainText: {
    get title() { return i18n.t("ui.mainText2"); },
    get intro() { return i18n.t("ui.howTheVerseOrLyricWordsLook"); },
    points: [
      { get label() { return i18n.t("ui.fontAndSize"); }, get text() { return i18n.t("ui.chooseTheTypefaceAndHowBigThe"); } },
      { get label() { return i18n.t("ui.boldItalicAndLetters"); }, get text() { return i18n.t("ui.makeTheWordsHeavierOrSlantedOr"); } },
      { get label() { return i18n.t("ui.colour"); }, get text() { return i18n.t("ui.theColourOfTheWordsPickOne"); } },
      { get label() { return i18n.t("ui.lineHeight2"); }, get text() { return i18n.t("ui.theSpaceBetweenLinesALittleMore"); } },
    ],
    get tip() { return i18n.t("ui.checkThePreviewWithALongVerse"); },
  },
  reference: {
    get title() { return i18n.t("ui.reference2"); },
    get intro() { return i18n.t("ui.theBibleReferenceShownWithTheVerse"); },
    points: [
      { get label() { return i18n.t("ui.sizeColourAndSpacing"); }, get text() { return i18n.t("ui.howBigTheReferenceIsItsColour"); } },
      { get label() { return i18n.t("ui.badgeBox2"); }, get text() { return i18n.t("ui.putsTheReferenceInASmallBox"); } },
      { get label() { return i18n.t("ui.badgeColourAndRadius"); }, get text() { return i18n.t("ui.theColourOfTheBoxAndHow"); } },
    ],
  },
  screenSpace: {
    get title() { return i18n.t("ui.screenSpace2"); },
    get intro() { return i18n.t("ui.whereTheWordsSitOnTheScreen"); },
    points: [
      { get label() { return i18n.t("ui.background"); }, get text() { return i18n.t("ui.whatIsBehindTheWordsAColour"); } },
      { get label() { return i18n.t("ui.shade2"); }, get text() { return i18n.t("ui.aDarkLayerOverTheBackgroundPicture"); } },
      { get label() { return i18n.t("ui.safeAreaAndPadding"); }, get text() { return i18n.t("ui.keepsTheWordsAwayFromTheEdges"); } },
      { get label() { return i18n.t("ui.height2"); }, get text() { return i18n.t("ui.howMuchOfTheScreenTheWords"); } },
    ],
  },
  lowerThird: {
    get title() { return i18n.t("ui.lowerThird2"); },
    get intro() { return i18n.t("ui.theCardAlongTheBottomOfThe"); },
    points: [
      { get label() { return i18n.t("ui.cardColour"); }, get text() { return i18n.t("ui.theColourOfTheCardBehindThe"); } },
      { get label() { return i18n.t("ui.corners2"); }, get text() { return i18n.t("ui.howRoundedTheCardSCornersAre"); } },
      { get label() { return i18n.t("ui.padding2"); }, get text() { return i18n.t("ui.theSpaceBetweenTheWordsAndThe"); } },
    ],
    get tip() { return i18n.t("ui.keepTheCardShortSoItDoes"); },
  },
  classicAnimation: {
    get title() { return i18n.t("ui.animation2"); },
    get intro() { return i18n.t("ui.howTheWordsComeOntoTheScreen"); },
    points: [
      { get label() { return i18n.t("ui.style"); }, get text() { return i18n.t("ui.noneFadeOrSlideUpFadeIs"); } },
      { get label() { return i18n.t("ui.speed"); }, get text() { return i18n.t("ui.fastNormalOrSmoothSlowerFeelsGentler"); } },
    ],
  },
  readability: {
    get title() { return i18n.t("ui.readability2"); },
    get intro() { return i18n.t("ui.extraHelpSoTheWordsStayClear"); },
    points: [
      { get label() { return i18n.t("ui.shadow2"); }, get text() { return i18n.t("ui.aSoftShadowBehindTheLettersIt"); } },
      { get label() { return i18n.t("ui.outline"); }, get text() { return i18n.t("ui.aThinLineAroundEachLetterIn"); } },
    ],
    get tip() { return i18n.t("ui.useOneOfTheTwoNotBoth"); },
  },
  themeBackground: {
    get title() { return i18n.t("ui.themeBackground"); },
    get intro() { return i18n.t("ui.whatIsBehindEverythingElseInThe"); },
    points: [
      { get label() { return i18n.t("ui.off"); }, get text() { return i18n.t("ui.seeThroughInObsTheCameraOr"); } },
      { get label() { return i18n.t("ui.colour"); }, get text() { return i18n.t("ui.aPlainColourOrAGradientOf"); } },
      { get label() { return i18n.t("ui.picture"); }, get text() { return i18n.t("ui.aPictureFromYourMediaLibraryOr"); } },
      { get label() { return i18n.t("ui.video"); }, get text() { return i18n.t("ui.aMovingBackgroundFromYourMediaLibrary"); } },
      { get label() { return i18n.t("ui.pattern"); }, get text() { return i18n.t("ui.aReadyMadeBackgroundPattern"); } },
    ],
    get tip() { return i18n.t("ui.ifAPictureOrVideoCanT"); },
  },
  layers: {
    get title() { return i18n.t("ui.layers"); },
    get intro() { return i18n.t("ui.thePartsThisThemeIsMadeOf"); },
    points: [
      { get label() { return i18n.t("ui.select"); }, get text() { return i18n.t("ui.clickALayerToChangeItIts"); } },
      { get label() { return i18n.t("ui.selectSeveral"); }, get text() { return i18n.t("ui.shiftCtrlOrClickToPickSeveral"); } },
      { get label() { return i18n.t("ui.moreActions"); }, get text() { return i18n.t("ui.rightClickALayerToChangeIts"); } },
      { get label() { return i18n.t("ui.order"); }, get text() { return i18n.t("ui.theTopOfTheListSitsIn"); } },
      { get label() { return i18n.t("ui.add2"); }, get text() { return i18n.t("ui.addsTextABoxAPictureOr"); } },
    ],
    get tip() { return i18n.t("ui.theVerseAndReferenceLayersAreFilled"); },
  },
  layerText: {
    get title() { return i18n.t("ui.textLayer"); },
    get intro() { return i18n.t("ui.wordsOnTheScreenTheVerseThe"); },
    points: [
      { get label() { return i18n.t("ui.shows"); }, get text() { return i18n.t("ui.whatTheLayerShowsWhenYouPresent"); } },
      { get label() { return i18n.t("ui.fontSizeAndColour"); }, get text() { return i18n.t("ui.howTheWordsLookLongTextShrinks"); } },
      { get label() { return i18n.t("ui.importantWordsColour"); }, get text() { return i18n.t("ui.wordsBetweenStarsInALyricShow"); } },
      { get label() { return i18n.t("ui.backgroundBar"); }, get text() { return i18n.t("ui.aColouredBarBehindTheWordsBar"); } },
      { get label() { return i18n.t("ui.layerName"); }, get text() { return i18n.t("ui.onlyYouSeeItItHelpsYou"); } },
    ],
  },
  layerBox: {
    get title() { return i18n.t("ui.boxLayer"); },
    get intro() { return i18n.t("ui.aShapeBehindOrAroundOtherLayers"); },
    points: [
      { get label() { return i18n.t("ui.background"); }, get text() { return i18n.t("ui.fillTheBoxWithAColourGradient"); } },
      { get label() { return i18n.t("ui.borderAndCorners"); }, get text() { return i18n.t("ui.aLineAroundTheBoxAndHow"); } },
      { get label() { return i18n.t("ui.glassBlur"); }, get text() { return i18n.t("ui.frostedGlassBehindTheBoxItTakes"); } },
      { get label() { return i18n.t("ui.opacity2"); }, get text() { return i18n.t("ui.howSeeThroughTheWholeBoxIs"); } },
    ],
  },
  layerImage: {
    get title() { return i18n.t("ui.imageLayer"); },
    get intro() { return i18n.t("ui.aPicturePlacedInTheThemeSuch"); },
    points: [
      { get label() { return i18n.t("ui.picture"); }, get text() { return i18n.t("ui.uploadAPictureOrPasteAnImage"); } },
      { get label() { return i18n.t("ui.fit"); }, get text() { return i18n.t("ui.coverFillsTheSpaceContainShowsThe"); } },
      { get label() { return i18n.t("ui.opacity2"); }, get text() { return i18n.t("ui.howSeeThroughThePictureIsLower"); } },
    ],
  },
  layerDivider: {
    get title() { return i18n.t("ui.lineLayer"); },
    get intro() { return i18n.t("ui.aStraightLineToSeparatePartsOf"); },
    points: [
      { get label() { return i18n.t("ui.colourAndThickness"); }, get text() { return i18n.t("ui.howTheLineLooks"); } },
      { get label() { return i18n.t("ui.positionAndSize"); }, get text() { return i18n.t("ui.dragItInThePreviewOrType"); } },
    ],
  },
  timerDigits: {
    get title() { return i18n.t("ui.timerDigits"); },
    get intro() { return i18n.t("ui.howTheCountdownNumbersLook"); },
    points: [
      { get label() { return i18n.t("ui.sevenSegment"); }, get text() { return i18n.t("ui.drawsTheDigitsLikeADigitalClock"); } },
      { get label() { return i18n.t("ui.flipOnChange"); }, get text() { return i18n.t("ui.aFlipAnimationEachTimeANumber"); } },
      { get label() { return i18n.t("ui.spacingLeanAndGlow"); }, get text() { return i18n.t("ui.theSpaceBetweenDigitsHowMuchThey"); } },
    ],
  },
  timerBar: {
    get title() { return i18n.t("ui.timerBar"); },
    get intro() { return i18n.t("ui.aBarThatShrinksAsTheCountdown"); },
    points: [
      { get label() { return i18n.t("ui.thicknessAndColour"); }, get text() { return i18n.t("ui.howTheBarLooks"); } },
      { get label() { return i18n.t("ui.behavesAs"); }, get text() { return i18n.t("ui.aNormalBoxOrOneLineThat"); } },
    ],
  },
  positionOnScreen: {
    get title() { return i18n.t("ui.positionOnScreen"); },
    get intro() { return i18n.t("ui.whereThisPartSitsOnTheScreen"); },
    points: [
      { get label() { return i18n.t("ui.across"); }, get text() { return i18n.t("ui.leftToRightPosition"); } },
      { get label() { return i18n.t("ui.upAndDown"); }, get text() { return i18n.t("ui.topToBottomPosition"); } },
    ],
    get tip() { return i18n.t("ui.youCanAlsoDragLayersInThe"); },
  },
  fill: {
    get title() { return i18n.t("ui.backgroundAndFill"); },
    get intro() { return i18n.t("ui.whatFillsThisLayer"); },
    points: [
      { get label() { return i18n.t("ui.colour"); }, get text() { return i18n.t("ui.aPlainColourPickingAColourReplaces"); } },
      { get label() { return i18n.t("ui.gradient"); }, get text() { return i18n.t("ui.twoColoursBlendingIntoEachOther"); } },
      { get label() { return i18n.t("ui.pictureOrVideo"); }, get text() { return i18n.t("ui.fillABoxWithAPictureOr"); } },
      { get label() { return i18n.t("ui.off"); }, get text() { return i18n.t("ui.nothingTheLayerIsSeeThroughAnd"); } },
    ],
  },
  layerAnimation: {
    get title() { return i18n.t("ui.animation2"); },
    get intro() { return i18n.t("ui.howThisLayerComesOntoTheScreen"); },
    points: [
      { get label() { return i18n.t("ui.animateIn"); }, get text() { return i18n.t("ui.howTheLayerAppearsSuchAsFade"); } },
      { get label() { return i18n.t("ui.animateOut"); }, get text() { return i18n.t("ui.howTheLayerLeavesTheScreen"); } },
      { get label() { return i18n.t("ui.timing"); }, get text() { return i18n.t("ui.giveLayersSlightlyDifferentStartTimesSo"); } },
    ],
    get tip() { return i18n.t("ui.gentleShortAnimationsLookBestInChurch"); },
  },
  exactPosition: {
    get title() { return i18n.t("ui.exactPositionAndSize"); },
    get intro() { return i18n.t("ui.typeExactNumbersInsteadOfDraggingIn"); },
    points: [
      { get label() { return i18n.t("ui.position"); }, get text() { return i18n.t("ui.howFarTheLayerIsFromThe"); } },
      { get label() { return i18n.t("ui.widthAndHeight"); }, get text() { return i18n.t("ui.theSizeOfTheLayer"); } },
      { get label() { return i18n.t("ui.opacity2"); }, get text() { return i18n.t("ui.howSeeThroughTheLayerIsFrom"); } },
    ],
  },
  textFineTuning: {
    get title() { return i18n.t("ui.textFineTuning"); },
    get intro() { return i18n.t("ui.smallAdjustmentsForHowTheWordsFit"); },
    points: [
      { get label() { return i18n.t("ui.letterSpacingAndLineHeight"); }, get text() { return i18n.t("ui.theSpaceBetweenLettersAndBetweenLines"); } },
      { get label() { return i18n.t("ui.maxLinesAndSmallestSize"); }, get text() { return i18n.t("ui.howManyLinesTheTextMayUse"); } },
      { get label() { return i18n.t("ui.textPlacement"); }, get text() { return i18n.t("ui.whereTheWordsSitInsideTheLayer"); } },
      { get label() { return i18n.t("ui.padding2"); }, get text() { return i18n.t("ui.theSpaceBetweenTheWordsAndThe2"); } },
    ],
  },
  shape: {
    get title() { return i18n.t("ui.shape"); },
    get intro() { return i18n.t("ui.theOutlineOfThisLayerOrThe"); },
    points: [
      { get label() { return i18n.t("ui.corners2"); }, get text() { return i18n.t("ui.howRoundedTheCornersAre"); } },
      { get label() { return i18n.t("ui.border"); }, get text() { return i18n.t("ui.aLineAroundTheShapeItsThickness"); } },
      { get label() { return i18n.t("ui.shadow2"); }, get text() { return i18n.t("ui.aDropShadowThatLiftsTheShape"); } },
    ],
  },
};

/** The "?" beside a heading. Click it to read what that part of the editor does. */
export function SectionHelp({ topic }: { topic: EditorHelpTopic }) {
  const { t: tr } = useTranslation();
  const [open, setOpen] = useState(false);
  const help = EDITOR_HELP[topic];
  return (
    <>
      <button
        type="button"
        className={`le-help-btn${open ? " le-help-btn--open" : ""}`}
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-label={tr("ui.help", { title: help.title })}
        title={tr("ui.whatIs", { value: help.title.toLowerCase() })}
        data-testid={`editor-help-${topic}`}
      >
        ?
      </button>
      {open && (
        <ModalDialog
          tone="info"
          icon={<HelpCircle size={26} />}
          title={help.title}
          width={520}
          zIndex={HELP_DIALOG_Z_INDEX}
          onClose={() => setOpen(false)}
          actions={[{ label: tr("ui.gotIt"), variant: "primary", autoFocus: true, onClick: () => setOpen(false) }]}
          extra={(
            <div className="le-help-dialog">
              <p className="le-help-dialog__intro">{help.intro}</p>
              <dl className="le-help-dialog__points">
                {help.points.map((point) => (
                  <div key={point.label} className="le-help-dialog__point">
                    <dt>{point.label}</dt>
                    <dd>{point.text}</dd>
                  </div>
                ))}
              </dl>
              {help.tip && <p className="le-help-dialog__tip">{help.tip}</p>}
            </div>
          )}
        />
      )}
    </>
  );
}
