import { describe, expect, it } from "vitest";
import { SupportTicketService } from "../lib/services/SupportTicketService";

describe("SupportTicketService.ticketNo", () => {
  it("matches TKT-YYMMDD-XXXXXX with the safe alphabet", () => {
    const no = SupportTicketService.ticketNo();
    expect(no).toMatch(/^TKT-\d{6}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
  });

  it("never contains look-alike characters 0 O 1 I", () => {
    for (let i = 0; i < 50; i++) {
      const suffix = SupportTicketService.ticketNo().split("-")[2];
      expect(suffix).not.toMatch(/[01OI]/);
    }
  });
});

describe("SupportTicketService.computeSla", () => {
  const now = new Date("2026-07-25T12:00:00.000Z");

  it("flags first response overdue when no response and past the window", () => {
    const created = new Date("2026-07-25T09:00:00.000Z");
    const sla = SupportTicketService.computeSla(
      { createdAt: created },
      { firstMin: 120, resolMin: 1440 },
      now
    );
    expect(sla.firstResponseOverdue).toBe(true);
    expect(sla.resolutionOverdue).toBe(false);
  });

  it("does not flag first response overdue when a response exists", () => {
    const created = new Date("2026-07-25T09:00:00.000Z");
    const sla = SupportTicketService.computeSla(
      { createdAt: created, firstResponseAt: new Date("2026-07-25T09:30:00.000Z") },
      { firstMin: 120, resolMin: 1440 },
      now
    );
    expect(sla.firstResponseOverdue).toBe(false);
  });

  it("does not flag within the window", () => {
    const created = new Date("2026-07-25T11:30:00.000Z");
    const sla = SupportTicketService.computeSla(
      { createdAt: created },
      { firstMin: 120, resolMin: 1440 },
      now
    );
    expect(sla.firstResponseOverdue).toBe(false);
    expect(sla.resolutionOverdue).toBe(false);
  });

  it("flags resolution overdue when unresolved past the resolution window", () => {
    const created = new Date("2026-07-23T09:00:00.000Z");
    const sla = SupportTicketService.computeSla(
      { createdAt: created },
      { firstMin: 120, resolMin: 1440 },
      now
    );
    expect(sla.resolutionOverdue).toBe(true);
  });
});
