import { API_BASE_URL } from "../API/http";
import { api } from "./payrollApi";

const originalFetch = global.fetch;

beforeEach(() => {
  document.cookie = "XSRF-TOKEN=; Max-Age=0; path=/";
  document.cookie = "XSRF-TOKEN=raw-csrf-cookie; path=/";
  global.fetch = jest.fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ token: "masked-csrf-token" }),
    })
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ id: 101 }),
    });
});

afterEach(() => {
  document.cookie = "XSRF-TOKEN=; Max-Age=0; path=/";
  if (originalFetch) global.fetch = originalFetch;
  else delete global.fetch;
});

test("sends the raw CSRF cookie with onboarding writes", async () => {
  await api.saveEmployeeOnboarding({ name: "Asha Rao" });

  expect(global.fetch).toHaveBeenNthCalledWith(1, `${API_BASE_URL}/users/csrf`, {
    credentials: "include",
  });
  const [, request] = global.fetch.mock.calls[1];
  expect(request.headers["X-XSRF-TOKEN"]).toBe("raw-csrf-cookie");
});

test("downloads a doctor's PDF payslip for the selected payroll month", async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    headers: { get: () => 'attachment; filename="payslip-2026-11.pdf"' },
    blob: async () => new Blob(["%PDF-1.4"], { type: "application/pdf" }),
  });

  const file = await api.downloadMyPayslip("2026-11");

  expect(global.fetch).toHaveBeenCalledWith(
    "http://localhost:8080/api/payroll/me/payslip?month=2026-11",
    { credentials: "include" },
  );
  expect(file.fileName).toBe("payslip-2026-11.pdf");
  expect(file.blob.type).toBe("application/pdf");
});

test("shows backend detail when the selected month has no payslip", async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: false,
    statusText: "Not Found",
    json: async () => ({ detail: "A processed payslip is not available for 2026-11" }),
  });
  await expect(api.downloadMyPayslip("2026-11"))
    .rejects.toThrow("A processed payslip is not available for 2026-11");
});

test("doctor leave requests send CSRF with the authenticated request", async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ token: "masked" }) })
    .mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ id: "leave-1" }) });

  await api.requestMyLeave({
    leaveType: "SICK",
    fromDate: "2026-11-02",
    toDate: "2026-11-03",
    reason: "Medical appointment",
  });

  expect(global.fetch).toHaveBeenNthCalledWith(2, "http://localhost:8080/api/leaves/me", expect.objectContaining({
    method: "POST",
    headers: expect.objectContaining({ "X-XSRF-TOKEN": "raw-csrf-cookie" }),
  }));
});

test("loads all leave requests without a pay-period filter", async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => [],
  });

  await api.leaveRequests();

  expect(global.fetch).toHaveBeenCalledWith(
    "http://localhost:8080/api/leaves",
    expect.objectContaining({ credentials: "include" }),
  );
});

test("doctor shift attendance uses Payroll and maps Payroll shift fields for the dashboard", async () => {
  const shift = {
    shiftId: "shift-1",
    employeeCode: "DOC-42",
    employeeName: "Dr Example",
    employeeRole: "Doctor",
    workDate: "2026-11-02",
    scheduledStart: "08:00",
    scheduledEnd: "16:00",
    shiftStatus: "SCHEDULED",
  };
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => [shift],
  });

  await expect(api.myShiftAttendance()).resolves.toEqual([expect.objectContaining({
    id: "shift-1",
    staffId: "DOC-42",
    staffName: "Dr Example",
    shiftDate: "2026-11-02",
    status: "SCHEDULED",
  })]);
  expect(global.fetch).toHaveBeenCalledWith(
    "http://localhost:8080/api/attendance/shifts/me",
    expect.objectContaining({ credentials: "include" }),
  );
});

test("overtime submissions use the Payroll API and include the request CSRF token", async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ token: "masked" }) })
    .mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ id: "ot-1" }) });

  await api.requestOvertime({
    overtimeDate: "2026-11-02",
    hours: 2,
    reason: "Emergency coverage",
  });

  expect(global.fetch).toHaveBeenNthCalledWith(2, "http://localhost:8080/api/overtime-requests", expect.objectContaining({
    method: "POST",
    credentials: "include",
    headers: expect.objectContaining({ "X-XSRF-TOKEN": "raw-csrf-cookie" }),
    body: JSON.stringify({
      overtimeDate: "2026-11-02",
      hours: 2,
      reason: "Emergency coverage",
    }),
  }));
});

test("employees load and save their own overtime payout bank details", async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ bank: "Example Bank", configured: true }) });

  await expect(api.myOvertimeBankDetails()).resolves.toEqual({
    bank: "Example Bank",
    configured: true,
  });
  expect(global.fetch).toHaveBeenCalledWith(
    "http://localhost:8080/api/overtime-requests/bank-details",
    expect.objectContaining({ credentials: "include" }),
  );

  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ token: "masked" }) })
    .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ configured: true }) });
  await api.saveMyOvertimeBankDetails({
    bank: "Example Bank",
    bankAccountNumber: "123456789012",
    ifscCode: "HDFC0001234",
  });

  expect(global.fetch).toHaveBeenNthCalledWith(2,
    "http://localhost:8080/api/overtime-requests/bank-details",
    expect.objectContaining({
      method: "PUT",
      credentials: "include",
      headers: expect.objectContaining({ "X-XSRF-TOKEN": "raw-csrf-cookie" }),
    }));
});

test("reviewers can fetch payout details for a specific overtime request", async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ bank: "Example Bank", bankAccountNumber: "123456789012", ifscCode: "HDFC0001234" }),
  });

  await expect(api.overtimePayoutDetails("ot-1")).resolves.toEqual({
    bank: "Example Bank",
    bankAccountNumber: "123456789012",
    ifscCode: "HDFC0001234",
  });
  expect(global.fetch).toHaveBeenCalledWith(
    "http://localhost:8080/api/overtime-requests/ot-1/payout-details",
    expect.objectContaining({ credentials: "include" }),
  );
});

test("separate overtime payouts are recorded through the Payroll API", async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ token: "masked" }) })
    .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ id: "ot-1", status: "PAID" }) });

  await api.markOvertimePaid("ot-1", {
    paymentDate: "2026-11-04",
    paymentReference: "BANK-123",
  });

  expect(global.fetch).toHaveBeenNthCalledWith(2,
    "http://localhost:8080/api/overtime-requests/ot-1/pay",
    expect.objectContaining({
      method: "PUT",
      headers: expect.objectContaining({ "X-XSRF-TOKEN": "raw-csrf-cookie" }),
    }));
});

test("HR allowance setup saves a role-based daily rate through Payroll", async () => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ token: "masked" }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ employeeRole: "Doctor" }) });

    await api.saveOvertimeSetting({ employeeRole: "Doctor", dailyAllowance: 10000 });

    expect(global.fetch).toHaveBeenNthCalledWith(2, "http://localhost:8080/api/overtime-settings", expect.objectContaining({
      method: "PUT",
      headers: expect.objectContaining({ "X-XSRF-TOKEN": "raw-csrf-cookie" }),
      body: JSON.stringify({ employeeRole: "Doctor", dailyAllowance: 10000 }),
    }));
});
