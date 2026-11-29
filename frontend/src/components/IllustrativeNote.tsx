/** The model's own statement that its numbers are illustrative, shown before the results. */
export function IllustrativeNote({ note }: { note: string }) {
  return (
    <p className="note" data-testid="illustrative-note">
      {note}
    </p>
  );
}
