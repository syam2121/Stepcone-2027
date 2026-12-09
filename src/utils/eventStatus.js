// An event is closed to new registrations when the admin switched it off (registrationClosed: true, the fee is kept)
// or, in older saved data, when its fee is the word "closed". The server refuses payments for closed events as well.
export const isEventClosed = (ev) =>
  !!ev && (ev.registrationClosed === true || String(ev.registrationFee ?? '').trim().toLowerCase() === 'closed');
