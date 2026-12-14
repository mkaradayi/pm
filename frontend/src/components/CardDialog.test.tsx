import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CardDialog } from "@/components/CardDialog";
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
});
