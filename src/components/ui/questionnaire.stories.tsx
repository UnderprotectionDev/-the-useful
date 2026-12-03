import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  Questionnaire,
  QuestionnaireItem,
  QuestionnaireTitle,
  QuestionnaireChoices,
  QuestionnaireChoice,
  QuestionnaireActions,
  QuestionnaireSubmit,
} from "./questionnaire";

const meta = {
  title: "Components/Questionnaire",
  component: Questionnaire,
} satisfies Meta<typeof Questionnaire>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Review: Story = {
  render: () => (
    <Questionnaire>
      <QuestionnaireItem name="stance">
        <QuestionnaireTitle>
          How should agents treat this Item?
        </QuestionnaireTitle>
        <QuestionnaireChoices>
          <QuestionnaireChoice value="rule">Rule</QuestionnaireChoice>
          <QuestionnaireChoice value="avoid">Avoid</QuestionnaireChoice>
        </QuestionnaireChoices>
      </QuestionnaireItem>
      <QuestionnaireActions>
        <QuestionnaireSubmit>Save</QuestionnaireSubmit>
      </QuestionnaireActions>
    </Questionnaire>
  ),
};
