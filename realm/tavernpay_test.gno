// Tests for TavernPay. Patterns follow examples/gno.land/r/demo/defi/atomicswap:
//   testing.SetRealm(testing.NewUserRealm(addr)) sets the caller,
//   testing.SetOriginSend simulates the -send envelope,
//   testing.IssueCoins funds the realm balance in tests (the envelope alone
//   does NOT credit the test bank — IssueCoins is the credit).
//
// NOTE on test isolation: `gno test` shares ONE bank and ONE realm state
// across test functions in this file (verified: a package var bumped in TestA
// is still bumped in TestB). Each test therefore defers resetTestState() and
// uses distinct testutils addresses per test. The solvency invariant is
// asserted on the DELTA from each test's starting realm balance
// (testStartBal), because coins issued by earlier tests stay in the bank.
package tavernpay

import (
	"chain"
	"chain/banker"
	"strings"
	"testing"
	"time"

	"gno.land/p/nt/avl/v0"
	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

var testStartBal int64

func resetTestState() {
	invoices = avl.Tree{}
	agents = avl.Tree{}
	receipts = avl.Tree{}
	nextInvoiceID = 1
	nextReceiptID = 1
	escrowTotal = 0
	allowanceTotal = 0
	bondTotal = 0
	testing.SetOriginSend(chain.Coins{})
}

func beginTest() {
	testStartBal = banker.NewReadonlyBanker().GetCoin(realmAddr(), denom)
}

// assertInvariant checks solvency: realm balance == starting balance +
// escrow + allowance + bond totals.
func assertInvariant(t *testing.T) {
	bal := banker.NewReadonlyBanker().GetCoin(realmAddr(), denom)
	want := testStartBal + escrowTotal + allowanceTotal + bondTotal
	if bal != want {
		t.Fatalf("invariant broken: realm balance %d, want %d (start %d + escrow %d + allowance %d + bond %d)",
			bal, want, testStartBal, escrowTotal, allowanceTotal, bondTotal)
	}
}

func balOf(addr address) int64 {
	return banker.NewReadonlyBanker().GetCoin(addr, denom)
}

// setUser MUST be inlined as testing.SetRealm(...) in the test body itself:
// SetRealm is frame-scoped (verified by probe) — called from a helper it
// sets the helper frame's realm, and the later cross() in the test body
// still sees the package realm, so IsUserCall() fails. Every call site
// below therefore writes the SetRealm line out in full.

// setSend simulates an attached send of `amount` ugnot, crediting the realm
// balance exactly as a real -send would. Unlike SetRealm, SetOriginSend and
// IssueCoins are machine-global, so this helper is safe.
func setSend(amount int64) {
	testing.SetOriginSend(chain.Coins{{Denom: denom, Amount: amount}})
	testing.IssueCoins(realmAddr(), chain.Coins{{Denom: denom, Amount: amount}})
}

// setSendNoCredit sets the envelope WITHOUT crediting the realm balance.
// Use it for calls expected to FAIL: in production a failed tx rolls the
// whole balance change back, but in `gno test` IssueCoins is outside the
// call, so crediting before a failing call would leave phantom coins that
// break the invariant. Paid calls that fail never move coins, so no credit
// is needed to test them.
func setSendNoCredit(amount int64) {
	testing.SetOriginSend(chain.Coins{{Denom: denom, Amount: amount}})
}

// clearSend empties the envelope (no attached funds).
func clearSend() {
	testing.SetOriginSend(chain.Coins{})
}
func advanceTime(d time.Duration) {
	ctx := testing.GetContext()
	ctx.Time = ctx.Time.Add(d)
	testing.SetContext(ctx)
}

// NOTE: crossing calls (CreateInvoice/Pay/...) must be written INLINE in the
// test body: a helper that calls fn(cross(cur)) crosses from the helper's
// frame, so cur.Previous() is the package realm instead of the user set by
// testing.SetRealm, and IsUserCall() fails. Likewise testing.SetRealm itself
// must be called in the test body (see setSend comment above).

// ---------------------------------------------------------------------------
// CreateInvoice
// ---------------------------------------------------------------------------

func TestCreateInvoice(cur realm, t *testing.T) {
	defer resetTestState()
	beginTest()
	creator := testutils.TestAddress("c1creator")
	judge := testutils.TestAddress("c1judge")

	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id := CreateInvoice(cross(cur), 1000000, "web design", judge, 24)
	uassert.Equal(t, int64(1), id)
	inv := GetInvoice(id)
	uassert.Equal(t, creator, inv.Creator)
	uassert.Equal(t, int64(1000000), inv.Amount)
	uassert.Equal(t, "web design", inv.Memo)
	uassert.Equal(t, judge, inv.Judge)
	uassert.Equal(t, statusCreated, inv.Status)
	uassert.Equal(t, address(""), inv.Payer)
	uassert.True(t, inv.ExpiresAt > inv.CreatedAt, "expiry must be after creation")
	uassert.Equal(t, inv.CreatedAt+24*3600, inv.ExpiresAt)
	assertInvariant(t)

	// Second invoice gets id 2.
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id2 := CreateInvoice(cross(cur), 500, "small", judge, 1)
	uassert.Equal(t, int64(2), id2)

	// Validation panics.
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "amount must be positive", func() {
		CreateInvoice(cross(cur), 0, "x", judge, 24)
	})
	uassert.AbortsWithMessage(t, cur, "judge cannot be the creator", func() {
		CreateInvoice(cross(cur), 100, "x", creator, 24)
	})
	uassert.AbortsWithMessage(t, cur, "judge address required", func() {
		CreateInvoice(cross(cur), 100, "x", "", 24)
	})
	uassert.AbortsWithMessage(t, cur, "expiryHours out of range (1..720)", func() {
		CreateInvoice(cross(cur), 100, "x", judge, 0)
	})
	uassert.AbortsWithMessage(t, cur, "expiryHours out of range (1..720)", func() {
		CreateInvoice(cross(cur), 100, "x", judge, 721)
	})
	uassert.AbortsWithMessage(t, cur, "memo too long", func() {
		CreateInvoice(cross(cur), 100, strings.Repeat("m", 281), judge, 24)
	})
	assertInvariant(t)
}

// ---------------------------------------------------------------------------
// Pay + ConfirmDelivery (happy path, exact money flows)
// ---------------------------------------------------------------------------

func TestPayAndConfirmDelivery(cur realm, t *testing.T) {
	defer resetTestState()
	beginTest()
	creator := testutils.TestAddress("p1creator")
	payer := testutils.TestAddress("p1payer")
	judge := testutils.TestAddress("p1judge")

	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id := CreateInvoice(cross(cur), 1000000, "test invoice", judge, 24)
	assertInvariant(t)

	testing.SetRealm(testing.NewUserRealm(payer))
	setSend(1000000)
	Pay(cross(cur), id)
	inv := GetInvoice(id)
	uassert.Equal(t, statusPaid, inv.Status)
	uassert.Equal(t, payer, inv.Payer)
	uassert.Equal(t, address(""), inv.Agent)
	uassert.True(t, inv.PaidAt > 0, "PaidAt must be set")
	uassert.Equal(t, inv.PaidAt+7*24*3600, inv.ReleaseAfter)
	uassert.Equal(t, int64(1000000), escrowTotal)
	// Receipt logged.
	r := GetReceipt(1)
	uassert.Equal(t, id, r.InvoiceID)
	uassert.Equal(t, payer, r.Payer)
	uassert.Equal(t, address(""), r.Agent)
	uassert.Equal(t, int64(1000000), r.Amount)
	assertInvariant(t)

	// Only the payer can confirm; payee cannot.
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "only the payer can confirm delivery", func() {
		ConfirmDelivery(cross(cur), id)
	})
	assertInvariant(t)

	// Payer confirms: full amount to payee, no fee.
	testing.SetRealm(testing.NewUserRealm(payer))
	clearSend()
	ConfirmDelivery(cross(cur), id)
	inv = GetInvoice(id)
	uassert.Equal(t, statusReleased, inv.Status)
	uassert.Equal(t, int64(1000000), balOf(creator))
	uassert.Equal(t, int64(0), escrowTotal)
	assertInvariant(t)
}

// ---------------------------------------------------------------------------
// Pay rejections
// ---------------------------------------------------------------------------

func TestPayRejects(cur realm, t *testing.T) {
	defer resetTestState()
	beginTest()
	creator := testutils.TestAddress("p2creator")
	payer := testutils.TestAddress("p2payer")
	judge := testutils.TestAddress("p2judge")

	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id := CreateInvoice(cross(cur), 1000000, "test invoice", judge, 24)

	// Underpayment rejected.
	testing.SetRealm(testing.NewUserRealm(payer))
	setSendNoCredit(999999)
	uassert.AbortsWithMessage(t, cur, "wrong amount: sent 999999, expected 1000000", func() {
		Pay(cross(cur), id)
	})
	// Overpayment rejected (no tips kept).
	testing.SetRealm(testing.NewUserRealm(payer))
	setSendNoCredit(1000001)
	uassert.AbortsWithMessage(t, cur, "wrong amount: sent 1000001, expected 1000000", func() {
		Pay(cross(cur), id)
	})
	// No funds at all rejected.
	testing.SetRealm(testing.NewUserRealm(payer))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "wrong amount: sent 0, expected 1000000", func() {
		Pay(cross(cur), id)
	})
	// Creator cannot pay their own invoice.
	testing.SetRealm(testing.NewUserRealm(creator))
	setSendNoCredit(1000000)
	uassert.AbortsWithMessage(t, cur, "payer cannot be the creator", func() {
		Pay(cross(cur), id)
	})
	// Judge cannot pay (they would rule on their own payment).
	testing.SetRealm(testing.NewUserRealm(judge))
	setSendNoCredit(1000000)
	uassert.AbortsWithMessage(t, cur, "payer cannot be the judge", func() {
		Pay(cross(cur), id)
	})
	uassert.Equal(t, statusCreated, GetInvoice(id).Status)
	uassert.Equal(t, int64(0), escrowTotal)

	// Correct payment succeeds, then double-pay is rejected.
	testing.SetRealm(testing.NewUserRealm(payer))
	setSend(1000000)
	Pay(cross(cur), id)
	testing.SetRealm(testing.NewUserRealm(payer))
	setSendNoCredit(1000000)
	uassert.AbortsWithMessage(t, cur, "invoice not payable", func() {
		Pay(cross(cur), id)
	})
	assertInvariant(t)

	// Expired invoice cannot be paid.
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id2 := CreateInvoice(cross(cur), 1000000, "test invoice", judge, 24)
	advanceTime(25 * time.Hour) // past the 24h expiry
	testing.SetRealm(testing.NewUserRealm(payer))
	setSendNoCredit(1000000)
	uassert.AbortsWithMessage(t, cur, "invoice expired", func() {
		Pay(cross(cur), id2)
	})
	assertInvariant(t)
}

// ---------------------------------------------------------------------------
// CancelInvoice
// ---------------------------------------------------------------------------

func TestCancelInvoice(cur realm, t *testing.T) {
	defer resetTestState()
	beginTest()
	creator := testutils.TestAddress("x1creator")
	other := testutils.TestAddress("x1other")
	payer := testutils.TestAddress("x1payer")
	judge := testutils.TestAddress("x1judge")

	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id := CreateInvoice(cross(cur), 1000000, "test invoice", judge, 24)
	// Non-creator cannot cancel.
	testing.SetRealm(testing.NewUserRealm(other))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "only the creator can cancel", func() {
		CancelInvoice(cross(cur), id)
	})
	// Creator cancels.
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	CancelInvoice(cross(cur), id)
	uassert.Equal(t, statusCancelled, GetInvoice(id).Status)
	assertInvariant(t)
	// Cancelled invoice cannot be paid.
	testing.SetRealm(testing.NewUserRealm(payer))
	setSendNoCredit(1000000)
	uassert.AbortsWithMessage(t, cur, "invoice not payable", func() {
		Pay(cross(cur), id)
	})
	// Paid invoice cannot be cancelled.
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id2 := CreateInvoice(cross(cur), 1000000, "test invoice", judge, 24)
	testing.SetRealm(testing.NewUserRealm(payer))
	setSend(1000000)
	Pay(cross(cur), id2)
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "only an unpaid invoice can be cancelled", func() {
		CancelInvoice(cross(cur), id2)
	})
	assertInvariant(t)
}

// ---------------------------------------------------------------------------
// ClaimRelease (timeout path)
// ---------------------------------------------------------------------------

func TestClaimRelease(cur realm, t *testing.T) {
	defer resetTestState()
	beginTest()
	creator := testutils.TestAddress("r1creator")
	payer := testutils.TestAddress("r1payer")
	judge := testutils.TestAddress("r1judge")

	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id := CreateInvoice(cross(cur), 1000000, "test invoice", judge, 24)
	testing.SetRealm(testing.NewUserRealm(payer))
	setSend(1000000)
	Pay(cross(cur), id)

	// Too early: payee cannot claim.
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "release timeout not reached", func() {
		ClaimRelease(cross(cur), id)
	})
	// Payer cannot claim at all.
	testing.SetRealm(testing.NewUserRealm(payer))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "only the payee can claim release", func() {
		ClaimRelease(cross(cur), id)
	})
	// After 7 days + 1s the payee claims in full.
	advanceTime(7*24*time.Hour + time.Second)
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	ClaimRelease(cross(cur), id)
	uassert.Equal(t, statusReleased, GetInvoice(id).Status)
	uassert.Equal(t, int64(1000000), balOf(creator))
	uassert.Equal(t, int64(0), escrowTotal)
	assertInvariant(t)
}

// ---------------------------------------------------------------------------
// Dispute -> judge rules release -> execute after appeal window
// ---------------------------------------------------------------------------

func TestDisputeReleaseRuling(cur realm, t *testing.T) {
	defer resetTestState()
	beginTest()
	creator := testutils.TestAddress("d1creator")
	payer := testutils.TestAddress("d1payer")
	judge := testutils.TestAddress("d1judge")
	other := testutils.TestAddress("d1other")

	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id := CreateInvoice(cross(cur), 1000000, "test invoice", judge, 24)
	testing.SetRealm(testing.NewUserRealm(payer))
	setSend(1000000)
	Pay(cross(cur), id)

	// Non-party cannot dispute.
	testing.SetRealm(testing.NewUserRealm(other))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "only a party to the invoice can dispute", func() {
		OpenDispute(cross(cur), id, "no")
	})
	// Payer disputes.
	testing.SetRealm(testing.NewUserRealm(payer))
	clearSend()
	OpenDispute(cross(cur), id, "never delivered")
	inv := GetInvoice(id)
	uassert.Equal(t, statusDisputed, inv.Status)
	uassert.Equal(t, "never delivered", inv.Reason)
	assertInvariant(t)

	// Release is blocked while disputed.
	testing.SetRealm(testing.NewUserRealm(payer))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "invoice not paid", func() {
		ConfirmDelivery(cross(cur), id)
	})

	// Judge bond for 1,000,000 ugnot = max(100000, 100000) = 100000.
	// Wrong bond rejected.
	testing.SetRealm(testing.NewUserRealm(judge))
	setSendNoCredit(99999)
	uassert.AbortsWithMessage(t, cur, "wrong amount: sent 99999, expected 100000", func() {
		RuleDispute(cross(cur), id, true)
	})
	// Non-judge cannot rule.
	testing.SetRealm(testing.NewUserRealm(other))
	setSendNoCredit(100000)
	uassert.AbortsWithMessage(t, cur, "only the judge can rule", func() {
		RuleDispute(cross(cur), id, true)
	})
	// Judge rules release with the exact bond.
	testing.SetRealm(testing.NewUserRealm(judge))
	setSend(100000)
	RuleDispute(cross(cur), id, true)
	inv = GetInvoice(id)
	uassert.Equal(t, rulingRelease, inv.Ruling)
	uassert.Equal(t, int64(100000), inv.JudgeBond)
	uassert.Equal(t, int64(100000), bondTotal)
	uassert.Equal(t, inv.RuledAt+48*3600, inv.AppealUntil)
	assertInvariant(t)
	// Double ruling rejected.
	testing.SetRealm(testing.NewUserRealm(judge))
	setSendNoCredit(100000)
	uassert.AbortsWithMessage(t, cur, "already ruled", func() {
		RuleDispute(cross(cur), id, false)
	})
	// Execute too early rejected.
	testing.SetRealm(testing.NewUserRealm(other))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "appeal window still open", func() {
		ExecuteRuling(cross(cur), id)
	})
	// After 48h: payee gets amount - 1% fee (990,000), judge gets bond + fee (110,000).
	advanceTime(48*time.Hour + time.Second)
	testing.SetRealm(testing.NewUserRealm(other)) // anyone may execute
	clearSend()
	ExecuteRuling(cross(cur), id)
	uassert.Equal(t, statusReleased, GetInvoice(id).Status)
	uassert.Equal(t, int64(990000), balOf(creator))
	uassert.Equal(t, int64(110000), balOf(judge))
	uassert.Equal(t, int64(0), escrowTotal)
	uassert.Equal(t, int64(0), bondTotal)
	assertInvariant(t)
}

// ---------------------------------------------------------------------------
// Dispute -> judge rules refund -> execute (payer gets amount - fee)
// ---------------------------------------------------------------------------

func TestDisputeRefundRuling(cur realm, t *testing.T) {
	defer resetTestState()
	beginTest()
	creator := testutils.TestAddress("d2creator")
	payer := testutils.TestAddress("d2payer")
	judge := testutils.TestAddress("d2judge")

	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id := CreateInvoice(cross(cur), 1000000, "test invoice", judge, 24)
	testing.SetRealm(testing.NewUserRealm(payer))
	setSend(1000000)
	Pay(cross(cur), id)
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	OpenDispute(cross(cur), id, "buyer claims refund")
	testing.SetRealm(testing.NewUserRealm(judge))
	setSend(100000)
	RuleDispute(cross(cur), id, false)
	advanceTime(49 * time.Hour)
	testing.SetRealm(testing.NewUserRealm(judge))
	clearSend()
	ExecuteRuling(cross(cur), id)
	uassert.Equal(t, statusRefunded, GetInvoice(id).Status)
	uassert.Equal(t, int64(990000), balOf(payer))
	uassert.Equal(t, int64(110000), balOf(judge))
	uassert.Equal(t, int64(0), balOf(creator))
	assertInvariant(t)
}

// ---------------------------------------------------------------------------
// Appeal slashes the judge bond 50/50 and refunds the payer in full.
// Odd bond (amount 1,000,010 -> bond 100,001) tests the exact split.
// ---------------------------------------------------------------------------

func TestAppealSlashesBond(cur realm, t *testing.T) {
	defer resetTestState()
	beginTest()
	creator := testutils.TestAddress("a1creator")
	payer := testutils.TestAddress("a1payer")
	judge := testutils.TestAddress("a1judge")
	other := testutils.TestAddress("a1other")

	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id := CreateInvoice(cross(cur), 1000010, "odd bond", judge, 24)
	testing.SetRealm(testing.NewUserRealm(payer))
	setSend(1000010)
	Pay(cross(cur), id)
	testing.SetRealm(testing.NewUserRealm(payer))
	clearSend()
	OpenDispute(cross(cur), id, "bad work")
	// Bond = 1,000,010 / 10 = 100,001 (odd — floor does not bind).
	testing.SetRealm(testing.NewUserRealm(judge))
	setSend(100001)
	RuleDispute(cross(cur), id, true)
	assertInvariant(t)

	// Non-party cannot appeal.
	testing.SetRealm(testing.NewUserRealm(other))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "only a party to the invoice can appeal", func() {
		Appeal(cross(cur), id)
	})
	// Payee appeals: payer gets amount + floor(bond/2), payee gets the rest.
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	Appeal(cross(cur), id)
	uassert.Equal(t, statusRefunded, GetInvoice(id).Status)
	uassert.Equal(t, int64(1000010+50000), balOf(payer))  // 1,050,010
	uassert.Equal(t, int64(50001), balOf(creator))        // bond - bond/2
	uassert.Equal(t, int64(0), balOf(judge))              // judge gets nothing
	uassert.Equal(t, int64(0), escrowTotal)
	uassert.Equal(t, int64(0), bondTotal)
	assertInvariant(t)

	// Appeal after the window closes is rejected (fresh dispute).
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id2 := CreateInvoice(cross(cur), 1000000, "test invoice", judge, 24)
	testing.SetRealm(testing.NewUserRealm(payer))
	setSend(1000000)
	Pay(cross(cur), id2)
	testing.SetRealm(testing.NewUserRealm(payer))
	clearSend()
	OpenDispute(cross(cur), id2, "again")
	testing.SetRealm(testing.NewUserRealm(judge))
	setSend(100000)
	RuleDispute(cross(cur), id2, true)
	advanceTime(49 * time.Hour)
	testing.SetRealm(testing.NewUserRealm(payer))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "appeal window closed", func() {
		Appeal(cross(cur), id2)
	})
	assertInvariant(t)
}

// ---------------------------------------------------------------------------
// Judge never rules -> either party forces a full refund after 7 days
// ---------------------------------------------------------------------------

func TestExpiredDisputeRefund(cur realm, t *testing.T) {
	defer resetTestState()
	beginTest()
	creator := testutils.TestAddress("e1creator")
	payer := testutils.TestAddress("e1payer")
	judge := testutils.TestAddress("e1judge")

	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id := CreateInvoice(cross(cur), 1000000, "test invoice", judge, 24)
	testing.SetRealm(testing.NewUserRealm(payer))
	setSend(1000000)
	Pay(cross(cur), id)
	testing.SetRealm(testing.NewUserRealm(payer))
	clearSend()
	OpenDispute(cross(cur), id, "judge MIA?")
	// Too early.
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "judge ruling window still open", func() {
		ResolveExpiredDispute(cross(cur), id)
	})
	// After 7 days: full refund to payer, no fee, no bond involved.
	advanceTime(7*24*time.Hour + time.Second)
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	ResolveExpiredDispute(cross(cur), id)
	uassert.Equal(t, statusRefunded, GetInvoice(id).Status)
	uassert.Equal(t, int64(1000000), balOf(payer))
	uassert.Equal(t, int64(0), escrowTotal)
	assertInvariant(t)
}

// ---------------------------------------------------------------------------
// Agent registry: register / fund / pay / limits / revoke / withdraw
// ---------------------------------------------------------------------------

func TestAgentLifecycle(cur realm, t *testing.T) {
	defer resetTestState()
	beginTest()
	owner := testutils.TestAddress("g1owner")
	agent := testutils.TestAddress("g1agent")
	creator := testutils.TestAddress("g1creator")
	judge := testutils.TestAddress("g1judge")
	other := testutils.TestAddress("g1other")

	// Register: spend limit 2,500,000, expiry 30 days.
	testing.SetRealm(testing.NewUserRealm(owner))
	clearSend()
	RegisterAgent(cross(cur), agent, "buyer-bot", 2500000, 24*30)
	ag := GetAgent(agent)
	uassert.Equal(t, owner, ag.Owner)
	uassert.Equal(t, "buyer-bot", ag.Name)
	uassert.Equal(t, int64(2500000), ag.SpendLimit)
	uassert.Equal(t, int64(0), ag.Funded)
	uassert.False(t, ag.Revoked)
	assertInvariant(t)

	// Double registration rejected.
	testing.SetRealm(testing.NewUserRealm(owner))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "agent already registered", func() {
		RegisterAgent(cross(cur), agent, "again", 100, 24)
	})
	// Non-owner cannot fund.
	testing.SetRealm(testing.NewUserRealm(other))
	setSendNoCredit(1000000)
	uassert.AbortsWithMessage(t, cur, "only the owner can fund", func() {
		FundAgent(cross(cur), agent, 1000000)
	})
	// Funding beyond the spend limit rejected.
	testing.SetRealm(testing.NewUserRealm(owner))
	setSendNoCredit(2500001)
	uassert.AbortsWithMessage(t, cur, "funding exceeds spend limit", func() {
		FundAgent(cross(cur), agent, 2500001)
	})
	// Wrong attached amount rejected.
	testing.SetRealm(testing.NewUserRealm(owner))
	setSendNoCredit(999999)
	uassert.AbortsWithMessage(t, cur, "wrong amount: sent 999999, expected 1000000", func() {
		FundAgent(cross(cur), agent, 1000000)
	})
	// Fund 2,000,000 (under the 2,500,000 limit).
	testing.SetRealm(testing.NewUserRealm(owner))
	setSend(2000000)
	FundAgent(cross(cur), agent, 2000000)
	ag = GetAgent(agent)
	uassert.Equal(t, int64(2000000), ag.Funded)
	uassert.Equal(t, int64(2000000), allowanceTotal)
	assertInvariant(t)

	// Agent pays invoice #1 (1,000,000): spent 1,000,000, allowance 1,000,000 left.
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id1 := CreateInvoice(cross(cur), 1000000, "test invoice", judge, 24)
	testing.SetRealm(testing.NewUserRealm(agent))
	clearSend()
	PayAsAgent(cross(cur), id1)
	ag = GetAgent(agent)
	uassert.Equal(t, int64(1000000), ag.Spent)
	uassert.Equal(t, int64(1000000), allowanceTotal)
	uassert.Equal(t, int64(1000000), escrowTotal)
	inv := GetInvoice(id1)
	uassert.Equal(t, owner, inv.Payer)
	uassert.Equal(t, agent, inv.Agent)
	r := GetReceipt(1)
	uassert.Equal(t, agent, r.Agent)
	uassert.Equal(t, owner, r.Payer)
	assertInvariant(t)

	// Second payment of 1,000,000: spent 2,000,000, allowance 0.
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id2 := CreateInvoice(cross(cur), 1000000, "test invoice", judge, 24)
	testing.SetRealm(testing.NewUserRealm(agent))
	clearSend()
	PayAsAgent(cross(cur), id2)
	ag = GetAgent(agent)
	uassert.Equal(t, int64(2000000), ag.Spent)
	// Invoice #3 (400,000): fits the spend limit (2,000,000 + 400,000 <=
	// 2,500,000) but the allowance is 0 -> "insufficient allowance".
	// (A 1,000,000 invoice here would hit "spend limit exceeded" first,
	// since the limit check runs before the allowance check.)
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id3 := CreateInvoice(cross(cur), 400000, "probe", judge, 24)
	testing.SetRealm(testing.NewUserRealm(agent))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "insufficient allowance", func() {
		PayAsAgent(cross(cur), id3)
	})
	// Agent must not attach new funds.
	testing.SetRealm(testing.NewUserRealm(agent))
	setSendNoCredit(1000000)
	uassert.AbortsWithMessage(t, cur, "agent payment takes no new funds", func() {
		PayAsAgent(cross(cur), id3)
	})
	assertInvariant(t)

	// Owner tops up 500,000 (funded 2,500,000 = limit). A 500,000 invoice
	// fits the fresh allowance exactly; agent pays it -> spent 2,500,000,
	// exactly at the spend limit.
	testing.SetRealm(testing.NewUserRealm(owner))
	setSend(500000)
	FundAgent(cross(cur), agent, 500000)
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id3 = CreateInvoice(cross(cur), 500000, "half", judge, 24)
	testing.SetRealm(testing.NewUserRealm(agent))
	clearSend()
	PayAsAgent(cross(cur), id3)
	ag = GetAgent(agent)
	uassert.Equal(t, int64(2500000), ag.Spent) // exactly at the limit
	assertInvariant(t)

	// Settle invoices #1-3 so funds leave escrow, then revoke.
	testing.SetRealm(testing.NewUserRealm(owner))
	clearSend()
	ConfirmDelivery(cross(cur), id1)
	ConfirmDelivery(cross(cur), id2)
	ConfirmDelivery(cross(cur), id3)
	uassert.Equal(t, int64(2500000), balOf(creator))
	uassert.Equal(t, int64(0), escrowTotal)
	uassert.Equal(t, int64(0), allowanceTotal)
	assertInvariant(t)

	// Revoke: only owner, once.
	testing.SetRealm(testing.NewUserRealm(other))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "only the owner can revoke", func() {
		RevokeAgent(cross(cur), agent)
	})
	testing.SetRealm(testing.NewUserRealm(owner))
	clearSend()
	RevokeAgent(cross(cur), agent)
	uassert.True(t, GetAgent(agent).Revoked, "agent must be revoked")
	testing.SetRealm(testing.NewUserRealm(owner))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "agent already revoked", func() {
		RevokeAgent(cross(cur), agent)
	})
	// Revoked agent cannot pay.
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id4 := CreateInvoice(cross(cur), 1000000, "test invoice", judge, 24)
	testing.SetRealm(testing.NewUserRealm(agent))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "agent revoked", func() {
		PayAsAgent(cross(cur), id4)
	})
	// Revoked agent cannot be funded either.
	testing.SetRealm(testing.NewUserRealm(owner))
	setSendNoCredit(100)
	uassert.AbortsWithMessage(t, cur, "agent revoked", func() {
		FundAgent(cross(cur), agent, 100)
	})
	assertInvariant(t)
}

// ---------------------------------------------------------------------------
// Agent expiry, withdraw, re-register
// ---------------------------------------------------------------------------

func TestAgentExpiryWithdrawReregister(cur realm, t *testing.T) {
	defer resetTestState()
	beginTest()
	owner := testutils.TestAddress("g2owner")
	agent := testutils.TestAddress("g2agent")
	creator := testutils.TestAddress("g2creator")
	judge := testutils.TestAddress("g2judge")

	testing.SetRealm(testing.NewUserRealm(owner))
	clearSend()
	RegisterAgent(cross(cur), agent, "short-lived", 1000000, 24) // 1 day
	testing.SetRealm(testing.NewUserRealm(owner))
	setSend(600000)
	FundAgent(cross(cur), agent, 600000)
	assertInvariant(t)

	// Owner withdraws 200,000 of unspent funds.
	testing.SetRealm(testing.NewUserRealm(owner))
	clearSend()
	WithdrawAgent(cross(cur), agent, 200000)
	uassert.Equal(t, int64(200000), balOf(owner))
	uassert.Equal(t, int64(400000), GetAgent(agent).Funded)
	uassert.Equal(t, int64(400000), allowanceTotal)
	// Over-withdraw rejected.
	testing.SetRealm(testing.NewUserRealm(owner))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "insufficient unspent funds", func() {
		WithdrawAgent(cross(cur), agent, 400001)
	})
	assertInvariant(t)

	// After expiry the agent cannot pay.
	advanceTime(25 * time.Hour)
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id := CreateInvoice(cross(cur), 1000000, "test invoice", judge, 24)
	testing.SetRealm(testing.NewUserRealm(agent))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "agent expired", func() {
		PayAsAgent(cross(cur), id)
	})
	// Owner withdraws the rest, revokes, and re-registers fresh.
	testing.SetRealm(testing.NewUserRealm(owner))
	clearSend()
	WithdrawAgent(cross(cur), agent, 400000)
	uassert.Equal(t, int64(600000), balOf(owner))
	uassert.Equal(t, int64(0), allowanceTotal)
	RevokeAgent(cross(cur), agent)
	testing.SetRealm(testing.NewUserRealm(owner))
	clearSend()
	RegisterAgent(cross(cur), agent, "reborn", 500000, 24)
	ag := GetAgent(agent)
	uassert.Equal(t, "reborn", ag.Name)
	uassert.Equal(t, int64(500000), ag.SpendLimit)
	uassert.Equal(t, int64(0), ag.Funded)
	uassert.Equal(t, int64(0), ag.Spent)
	uassert.False(t, ag.Revoked)
	assertInvariant(t)
}

// Re-register with unspent funds still locked is rejected (no orphaned money).
func TestAgentReregisterBlockedWithFunds(cur realm, t *testing.T) {
	defer resetTestState()
	beginTest()
	owner := testutils.TestAddress("g3owner")
	agent := testutils.TestAddress("g3agent")

	testing.SetRealm(testing.NewUserRealm(owner))
	clearSend()
	RegisterAgent(cross(cur), agent, "bot", 1000000, 24)
	testing.SetRealm(testing.NewUserRealm(owner))
	setSend(100000)
	FundAgent(cross(cur), agent, 100000)
	testing.SetRealm(testing.NewUserRealm(owner))
	clearSend()
	RevokeAgent(cross(cur), agent)
	testing.SetRealm(testing.NewUserRealm(owner))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "withdraw remaining funds first", func() {
		RegisterAgent(cross(cur), agent, "bot2", 1000000, 24)
	})
	assertInvariant(t)
}

// ---------------------------------------------------------------------------
// Spend limit is enforced even when allowance would cover it.
// (Fund up to limit, spend part, withdraw rest, re-fund: spent + amount is
// the binding check — covered here by funding exactly to the limit and
// attempting two payments whose sum exceeds it.)
// ---------------------------------------------------------------------------

func TestAgentSpendLimitBinding(cur realm, t *testing.T) {
	defer resetTestState()
	beginTest()
	owner := testutils.TestAddress("g4owner")
	agent := testutils.TestAddress("g4agent")
	creator := testutils.TestAddress("g4creator")
	judge := testutils.TestAddress("g4judge")

	testing.SetRealm(testing.NewUserRealm(owner))
	clearSend()
	RegisterAgent(cross(cur), agent, "capped", 1500000, 24*30)
	testing.SetRealm(testing.NewUserRealm(owner))
	setSend(1500000)
	FundAgent(cross(cur), agent, 1500000)
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id1 := CreateInvoice(cross(cur), 1000000, "test invoice", judge, 24)
	testing.SetRealm(testing.NewUserRealm(agent))
	clearSend()
	PayAsAgent(cross(cur), id1) // spent 1,000,000 of 1,500,000
	// Pay a 500,000 invoice (spent -> 1,500,000 = exactly the limit).
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id2 := CreateInvoice(cross(cur), 500000, "half", judge, 24)
	testing.SetRealm(testing.NewUserRealm(agent))
	clearSend()
	PayAsAgent(cross(cur), id2)
	uassert.Equal(t, int64(1500000), GetAgent(agent).Spent)
	// Any further payment fails on the spend limit (checked before the
	// allowance check, so this is the limit's own error, not the allowance's).
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id3 := CreateInvoice(cross(cur), 1, "dust", judge, 24)
	testing.SetRealm(testing.NewUserRealm(agent))
	clearSend()
	uassert.AbortsWithMessage(t, cur, "spend limit exceeded", func() {
		PayAsAgent(cross(cur), id3)
	})
	assertInvariant(t)
}

// ---------------------------------------------------------------------------
// Combined flow: invariant holds after every step of a mixed scenario
// ---------------------------------------------------------------------------

func TestCombinedFlowInvariant(cur realm, t *testing.T) {
	defer resetTestState()
	beginTest()
	owner := testutils.TestAddress("m1owner")
	agent := testutils.TestAddress("m1agent")
	creator := testutils.TestAddress("m1creator")
	payer := testutils.TestAddress("m1payer")
	judge := testutils.TestAddress("m1judge")

	testing.SetRealm(testing.NewUserRealm(owner))
	clearSend()
	RegisterAgent(cross(cur), agent, "mix", 5000000, 24*30)
	assertInvariant(t)
	testing.SetRealm(testing.NewUserRealm(owner))
	setSend(2000000)
	FundAgent(cross(cur), agent, 2000000)
	assertInvariant(t)

	// Agent pays invoice 1.
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id1 := CreateInvoice(cross(cur), 1000000, "test invoice", judge, 24)
	testing.SetRealm(testing.NewUserRealm(agent))
	clearSend()
	PayAsAgent(cross(cur), id1)
	assertInvariant(t)
	// Human pays invoice 2, disputes it, judge rules refund, executes.
	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	id2 := CreateInvoice(cross(cur), 1000000, "test invoice", judge, 24)
	testing.SetRealm(testing.NewUserRealm(payer))
	setSend(1000000)
	Pay(cross(cur), id2)
	assertInvariant(t)
	testing.SetRealm(testing.NewUserRealm(payer))
	clearSend()
	OpenDispute(cross(cur), id2, "refund please")
	assertInvariant(t)
	testing.SetRealm(testing.NewUserRealm(judge))
	setSend(100000)
	RuleDispute(cross(cur), id2, false)
	assertInvariant(t)
	advanceTime(49 * time.Hour)
	testing.SetRealm(testing.NewUserRealm(judge))
	clearSend()
	ExecuteRuling(cross(cur), id2)
	assertInvariant(t)
	// Agent invoice 1 released by payer confirmation.
	testing.SetRealm(testing.NewUserRealm(owner))
	clearSend()
	ConfirmDelivery(cross(cur), id1)
	assertInvariant(t)
	// Owner withdraws leftover allowance (1,000,000).
	testing.SetRealm(testing.NewUserRealm(owner))
	clearSend()
	WithdrawAgent(cross(cur), agent, 1000000)
	assertInvariant(t)

	uassert.Equal(t, int64(0), escrowTotal)
	uassert.Equal(t, int64(0), allowanceTotal)
	uassert.Equal(t, int64(0), bondTotal)
	uassert.Equal(t, int64(1000000), balOf(creator)) // invoice 1
	uassert.Equal(t, int64(990000), balOf(payer))    // invoice 2 refund minus fee
	uassert.Equal(t, int64(110000), balOf(judge))    // bond + fee
	uassert.Equal(t, int64(1000000), balOf(owner))   // withdrawn allowance
	assertInvariant(t)
}

// ---------------------------------------------------------------------------
// Getters, list ordering (incl. >9 items — padID must order numerically),
// stats, Render
// ---------------------------------------------------------------------------

func TestGettersListsRender(cur realm, t *testing.T) {
	defer resetTestState()
	beginTest()
	creator := testutils.TestAddress("L1creator")
	judge := testutils.TestAddress("L1judge")

	// Create 12 invoices (ids 1..12).
	for i := 0; i < 12; i++ {
		testing.SetRealm(testing.NewUserRealm(creator))
		clearSend()
		CreateInvoice(cross(cur), int64(1000+i), "memo", judge, 24)
	}
	// Latest-first: 12 down to 3 for limit 10 (padID ordering proof).
	list := ListInvoices(10)
	uassert.Equal(t, 10, len(list))
	uassert.Equal(t, int64(12), list[0].ID)
	uassert.Equal(t, int64(3), list[9].ID)
	// Default limit clamps; oversized limit clamps to 100.
	uassert.Equal(t, 12, len(ListInvoices(0)))
	uassert.Equal(t, 12, len(ListInvoices(500)))

	s := GetStats()
	uassert.Equal(t, int64(12), s.InvoiceCount)
	uassert.Equal(t, int64(0), s.PaidCount)
	uassert.Equal(t, int64(0), s.EscrowTotal)
	uassert.Equal(t, testStartBal, s.RealmBalance)

	// Render home lists the newest invoice first and shows totals.
	home := Render("")
	uassert.True(t, strings.Contains(home, "TavernPay"), "home must title TavernPay")
	uassert.True(t, strings.Contains(home, "#12"), "home must list invoice #12")
	detail := Render("invoice/12")
	uassert.True(t, strings.Contains(detail, "Invoice #12"), "detail must title #12")
	uassert.True(t, strings.Contains(detail, "created"), "detail must show status")
	uassert.True(t, strings.Contains(Render("invoice/99"), "not found"), "unknown invoice")
	uassert.True(t, strings.Contains(Render("agents"), "No agents"), "agents page empty")
	uassert.True(t, strings.Contains(Render("receipts"), "No payments"), "receipts page empty")
	uassert.True(t, strings.Contains(Render("nope"), "Unknown page"), "unknown path")
	assertInvariant(t)
}

// Render sanitizes user-supplied memo text (no raw markdown injection).
func TestRenderSanitizesMemo(cur realm, t *testing.T) {
	defer resetTestState()
	beginTest()
	creator := testutils.TestAddress("s1creator")
	judge := testutils.TestAddress("s1judge")

	testing.SetRealm(testing.NewUserRealm(creator))
	clearSend()
	CreateInvoice(cross(cur), 100, "# evil [x](https://example.com)", judge, 24)
	home := Render("")
	// The raw "# evil" heading must not survive as a markdown heading, and
	// the raw link must not survive as a clickable link.
	uassert.True(t, !strings.Contains(home, "\n# evil"), "memo must not inject a heading")
	uassert.True(t, !strings.Contains(home, "[x](https://example.com)"), "memo link must be escaped")
	assertInvariant(t)
}
