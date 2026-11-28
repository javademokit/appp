import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api } from "./payrollApi";
import LeaveApprovals from "./LeaveApprovals";

jest.mock("./payrollApi", () => ({ api: {
  leaveRequests: jest.fn(),
  decideLeaveRequest: jest.fn(),
} }));

test("approves a pending request and refreshes the displayed decision", async () => {
  api.leaveRequests
    .mockResolvedValueOnce([{
      id: "leave-1",
      employeeName: "Dr. Example",
      employeeCode: "DOC-42",
      leaveType: "SICK",
      fromDate: "2026-12-02",
      toDate: "2026-12-03",
      reason: "Medical appointment",
      status: "PENDING",
    }])
    .mockResolvedValueOnce([{
      id: "leave-1",
      employeeName: "Dr. Example",
      employeeCode: "DOC-42",
      leaveType: "SICK",
      fromDate: "2026-11-02",
      toDate: "2026-11-03",
      reason: "Medical appointment",
      status: "APPROVED",
      reviewedBy: "hr@example.com",
    }]);
  api.decideLeaveRequest.mockResolvedValue({});
  const notify = jest.fn();

  render(<LeaveApprovals month="2026-11" notify={notify} />);
  fireEvent.click(await screen.findByRole("button", { name: "Approve" }));

  expect(api.leaveRequests).toHaveBeenCalledWith();
  await waitFor(() => expect(api.decideLeaveRequest).toHaveBeenCalledWith("leave-1", "approve"));
  expect(await screen.findByText("APPROVED")).toBeInTheDocument();
  expect(screen.getByText("Reviewed by hr@example.com")).toBeInTheDocument();
  expect(notify).toHaveBeenCalledWith("Leave approved and marked as paid.");
});
