import type { JSXElement } from "solid-js";

import { CommandlineModal } from "../../components/modals/CommandlineModal";
import { CustomTestDurationModal } from "../../components/modals/CustomTestDurationModal";
import { CustomTextModal } from "../../components/modals/CustomTextModal";
import { CustomWordAmountModal } from "../../components/modals/CustomWordAmountModal";
import { EditResultTagsModal } from "../../components/modals/EditResultTagsModal";
import { MobileTestConfigModal } from "../../components/modals/MobileTestConfigModal";
import { PbTablesModal } from "../../components/modals/PbTablesModal";
import { PractiseWordsModal } from "../../components/modals/PractiseWordsModal";
import { AddPresetModal } from "../../components/modals/preset/AddPresetModal";
import { EditPresetModal } from "../../components/modals/preset/EditPresetModal";
import { QuoteSearchModal } from "../../components/modals/QuoteSearchModal";
import { SimpleModal } from "../../components/modals/SimpleModal";
import { TheRestModal } from "../../components/modals/TheRestModal";

export function DesktopModals(): JSXElement {
  return (
    <>
      <CommandlineModal />
      <PractiseWordsModal />
      <TheRestModal />
      <SimpleModal />
      <AddPresetModal />
      <EditPresetModal />
      <EditResultTagsModal />
      <CustomTextModal />
      <CustomTestDurationModal />
      <CustomWordAmountModal />
      <MobileTestConfigModal />
      <PbTablesModal />
      <QuoteSearchModal />
    </>
  );
}
