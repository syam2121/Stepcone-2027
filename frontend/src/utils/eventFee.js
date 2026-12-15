// "Per person" fees: when an event's fee label (feeUnit) says per person, every team member pays the fee.
// The server applies the same rule (backend/paymentgateway.php) and works out the real amount.
export const isPerPerson = (event) => /person|participant|member|head|candidate/i.test(String((event && event.feeUnit) || ''));
export const teamFee = (event, people) => {
  const fee = Number(event && event.registrationFee);
  if (!Number.isFinite(fee)) return event && event.registrationFee;
  return isPerPerson(event) ? fee * Math.max(1, Number(people) || 1) : fee;
};
