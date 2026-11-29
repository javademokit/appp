import { createMedicalRecordsPdf } from './medicalRecordsPdf';

test('creates a PDF containing consultation details and prescribed medicine instructions', async () => {
  const pdf = createMedicalRecordsPdf({
    consultations: [{
      id: 'consultation-1',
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
  }, { patientId: 'PT-123456', patientName: 'A Patient' });

  const contents = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(pdf);
  });
  expect(pdf.type).toBe('application/pdf');
  expect(contents).toContain('%PDF-1.4');
  expect(contents).toContain('Recurring headache');
  expect(contents).toContain('Review if symptoms persist');
  expect(contents).toContain('Amoxicillin');
  expect(contents).toContain('Take after meals');
});
