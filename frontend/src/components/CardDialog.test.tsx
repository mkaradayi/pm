import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CardDialog } from "@/components/CardDialog";
import { CardMeta } from "@/components/CardMeta";
import { sampleBoard } from "@/test/board";

const card = sampleBoard.cards["card-3"];

const renderDialog = () => {
  const onSave = vi.fn();
  const onClose = vi.fn();
  render(<CardDialog card={card} onSave={onSave} onClose={onClose} />);
  return { onSave, onClose };
};

describe("CardDialog", () => {
  it("shows the card's values", () => {
    renderDialog();
    expect(screen.getByLabelText("Title")).toHaveValue(card.title);
    expect(screen.getByLabelText("Details")).toHaveValue(card.details);
    expect(screen.getByLabelText("Priority")).toHaveValue("");
    expect(screen.getByLabelText("Due date")).toHaveValue("2026-03-15");
    expect(screen.getByLabelText("Labels")).toHaveValue("design");
  });

  it("does not save an empty title", async () => {
    const { onSave } = renderDialog();
    await userEvent.clear(screen.getByLabelText("Title"));
    await userEvent.type(screen.getByLabelText("Title"), "   ");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).not.toHaveBeenCalled();
  });

  it("trims the title and details", async () => {
    const { onSave } = renderDialog();
    await userEvent.type(screen.getByLabelText("Title"), "  ");
    await userEvent.type(screen.getByLabelText("Details"), "  ");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith(card);
  });

  it("closes with Close, the backdrop and Escape", async () => {
    const { onClose, onSave } = renderDialog();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    await userEvent.click(screen.getByRole("dialog").parentElement!);
    await userEvent.type(screen.getByLabelText("Title"), "{Escape}");
    expect(onClose).toHaveBeenCalledTimes(3);
    expect(onSave).not.toHaveBeenCalled();
  });

  describe("checklist", () => {
    const withChecklist = sampleBoard.cards["card-5"];

    const renderChecklist = () => {
      const onSave = vi.fn();
      render(<CardDialog card={withChecklist} onSave={onSave} onClose={() => {}} />);
      return onSave;
    };

    it("shows the items and progress", () => {
      renderChecklist();
      expect(screen.getByText("Checklist (1/2)")).toBeInTheDocument();
      expect(screen.getByLabelText("Spacing scale")).toBeChecked();
      expect(screen.getByLabelText("Type hierarchy")).not.toBeChecked();
    });

    it("adds, ticks and removes items, then saves", async () => {
      const onSave = renderChecklist();
      // Enter adds an item instead of saving the card
      await userEvent.type(screen.getByLabelText("New checklist item"), " Icons {Enter}");
      expect(onSave).not.toHaveBeenCalled();
      await userEvent.type(screen.getByLabelText("New checklist item"), "Colors");
      await userEvent.click(screen.getByRole("button", { name: "Add item" }));
      // Empty items are ignored
      await userEvent.type(screen.getByLabelText("New checklist item"), "   {Enter}");

      await userEvent.click(screen.getByLabelText("Type hierarchy"));
      await userEvent.click(screen.getByRole("button", { name: "Remove Spacing scale" }));
      expect(screen.getByText("Checklist (1/3)")).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Save" }));

      const saved = onSave.mock.calls[0][0];
      expect(saved.checklist.map(({ text, done }: { text: string; done: boolean }) => [text, done])).toEqual([
        ["Type hierarchy", true],
        ["Icons", false],
        ["Colors", false],
      ]);
      expect(new Set(saved.checklist.map((item: { id: string }) => item.id)).size).toBe(3);
    });

    it("shows progress on the card", () => {
      render(<CardMeta card={withChecklist} />);
      expect(screen.getByTitle("Checklist")).toHaveTextContent("1/2");
    });
  });
});
