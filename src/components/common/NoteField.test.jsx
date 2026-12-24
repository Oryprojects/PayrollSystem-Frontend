import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { useState } from 'react';
import NoteField from './NoteField';

function Harness({ initial = '', ...rest }) {
  const [v, setV] = useState(initial);
  return <NoteField value={v} onChange={setV} aria-label="Note" {...rest} />;
}

describe('NoteField', () => {
  it('limits to 500 by default and shows the count', () => {
    render(<Harness />);
    const box = screen.getByRole('textbox', { name: 'Note' });
    expect(box).toHaveAttribute('maxlength', '500');
    fireEvent.change(box, { target: { value: 'a'.repeat(499) } });
    expect(screen.getByTestId('note-counter')).toHaveTextContent('499 / 500');
    expect(screen.getByTestId('note-counter')).not.toHaveTextContent('limit reached');
  });

  it('says so at the limit, and a custom limit is honoured', () => {
    render(<Harness maxLength={20} initial={'b'.repeat(20)} />);
    expect(screen.getByRole('textbox')).toHaveAttribute('maxlength', '20');
    expect(screen.getByTestId('note-counter')).toHaveTextContent('20 / 20 - limit reached');
  });

  it('wraps a long unbroken word inside the box and passes the text (not the event) to onChange', () => {
    const onChange = vi.fn();
    render(<NoteField value="" onChange={onChange} aria-label="Note" />);
    expect(screen.getByRole('textbox')).toHaveStyle({ overflowWrap: 'anywhere' });
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'hello' } });
    expect(onChange).toHaveBeenCalledWith('hello');
  });
});
