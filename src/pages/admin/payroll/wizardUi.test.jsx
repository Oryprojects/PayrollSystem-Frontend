import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ConfirmDialog, DeletePaidRunDialog } from './wizardUi';

describe('DeletePaidRunDialog — a paid month is deleted only with a reason on record', () => {
  const open = () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<DeletePaidRunDialog periodLabel="AUG 2026" onConfirm={onConfirm} onCancel={onCancel} />);
    return { onConfirm, onCancel, button: screen.getByRole('button', { name: 'Delete permanently' }) };
  };
  const reason = (v) => fireEvent.change(screen.getByLabelText(/Why is this paid run being deleted/), { target: { value: v } });
  const typed = (v) => fireEvent.change(screen.getByLabelText(/to confirm/), { target: { value: v } });

  it('is off until there is a reason of at least ten characters AND DELETE has been typed', () => {
    const { button } = open();
    expect(button).toBeDisabled();
    typed('DELETE');
    expect(button).toBeDisabled();                    // the word alone is not enough
    reason('too short');
    expect(button).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('at least 10 characters');
    reason('Attendance was uploaded for the wrong month');
    expect(button).toBeEnabled();
    typed('delete');
    expect(button).toBeDisabled();                    // it has to be DELETE
  });

  it('hands the trimmed reason to the caller, and Cancel and Escape close it', () => {
    const { button, onConfirm, onCancel } = open();
    typed('DELETE');
    reason('   Attendance was uploaded for the wrong month   ');
    fireEvent.click(button);
    expect(onConfirm).toHaveBeenCalledWith('Attendance was uploaded for the wrong month');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('says plainly what is lost and that later months then wait', () => {
    open();
    expect(screen.getByRole('dialog')).toHaveTextContent('no later month can move until it is paid again');
    expect(screen.getByRole('dialog')).toHaveTextContent('This cannot be undone');
  });
});

describe('ConfirmDialog', () => {
  it('does not close on Escape while it is working, and shows the busy label', () => {
    const onCancel = vi.fn();
    render(<ConfirmDialog title="Do it?" busy onConfirm={() => {}} onCancel={onCancel}>Sure?</ConfirmDialog>);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Working…' })).toBeDisabled();
  });
});
