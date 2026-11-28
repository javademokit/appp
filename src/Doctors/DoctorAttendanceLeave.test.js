import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api as payrollApi } from "../payrollDesk/payrollApi";
import DoctorAttendanceLeave from "./DoctorAttendanceLeave";

jest.mock("../payrollDesk/payrollApi", () => ({ api: {
  myLeaveRequests: jest.fn(),
  requestMyLeave: jest.fn(),
} }));

beforeEach(() => {
  payrollApi.myLeaveRequests.mockResolvedValue([]);
  payrollApi.requestMyLeave.mockResolvedValue({ id: "leave-1" });
});

afterEach(() => jest.clearAllMocks());

test("submits a doctor leave request and shows it in request history", async () => {
  const from = new Date();
  from.setDate(from.getDate() + 1);
  const to = new Date(from);
  to.setDate(to.getDate() + 1);
  const dateValue = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const fromDate = dateValue(from);
  const toDate = dateValue(to);
  payrollApi.myLeaveRequests
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{
      id: "leave-1",
      leaveType: "SICK",
      fromDate,
      toDate,
      reason: "Medical appointment",
      status: "PENDING",
    }]);

  render(<DoctorAttendanceLeave shifts={[{
    id: "shift-1",
    shiftDate: "2026-11-02",
    department: "Cardiology",
    startTime: "08:00",
    endTime: "16:30",
    status: "COMPLETED",
    checkInAt: "2026-11-02T08:00:00Z",
    checkOutAt: "2026-11-02T16:30:00Z",
  }]} />);
  expect(screen.getByText("8h 30m")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("From"), { target: { value: fromDate } });
  fireEvent.change(screen.getByLabelText("To"), { target: { value: toDate } });
  fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Medical appointment" } });
  fireEvent.click(screen.getByRole("button", { name: "Submit leave request" }));

  await waitFor(() => expect(payrollApi.requestMyLeave).toHaveBeenCalledWith({
    leaveType: "SICK",
    fromDate,
    toDate,
    reason: "Medical appointment",
  }));
  expect(await screen.findByText("Medical appointment")).toBeInTheDocument();
  expect(screen.getByText("pending")).toBeInTheDocument();
});
