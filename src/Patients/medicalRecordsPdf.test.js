import { createMedicalRecordsPdf } from './medicalRecordsPdf';

test('creates a PDF containing consultation details and prescribed medicine instructions', async () => {
  const pdf = createMedicalRecordsPdf({
    consultations: [{
      id: 'consultation-1',
      doctorId: 'doctor-profile-1',
      doctorName: 'Dr. Example',
      symptoms: 'Recurring headache',
      bloodPressure: '120/80 mmHg',
      diagnosis: 'Tension headache',
      prescription: 'Rest and hydration',
      doctorNotes: 'Review if symptoms persist',
      followUpDate: '2030-01-10',
      createdAt: '2030-01-03T10:00:00Z',
    }],
    prescriptions: [{
      id: 'rx-1',
      consultationId: 'consultation-1',
      status: 'PENDING',
      medications: [{
        name: 'Amoxicillin',
        strength: '250 mg',
        dosageForm: 'Capsule',
        dose: '1 capsule',
        route: 'Oral',
        frequency: 'Twice daily',
        duration: '5 days',
        quantity: 10,
        instructions: 'Take after meals',
      }],
    }],
  }, {
    patientId: 'PT-123456',
    patientName: 'A Patient',
    patientAge: '37',
    gender: 'Female',
    patientmobileNo: '9876543210',
  });

  const contents = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(pdf);
  });
  expect(pdf.type).toBe('application/pdf');
  expect(contents).toContain('%PDF-1.4');
  expect(contents).toContain('MEDCARE HOSPITAL');
  expect(contents).toContain('Whitefield, Bengaluru');
  expect(contents).toContain('18000555422');
  expect(contents).toContain('admin@medora.local');
  expect(contents).toContain('Patient ID');
  expect(contents).toContain('PT-123456');
  expect(contents).toContain('Age / gender');
  expect(contents).toContain('37 years / Female');
  expect(contents).toContain('Patient mobile');
  expect(contents).toContain('9876543210');
  expect(contents).toContain('Doctor');
  expect(contents).toContain('Dr. Example');
  expect(contents).toContain('Doctor ID');
  expect(contents).toContain('doctor-profile-1');
  expect(contents).toContain("Doctor's signature");
  expect(contents).toContain('Printed on:');
  expect(contents).toContain('Recurring headache');
  expect(contents).toContain('Review if symptoms persist');
  expect(contents).toContain('Amoxicillin');
  expect(contents).toContain('Take after meals');
});
