// frontend/src/components/Stepper.jsx
// Shows progress through the 6-step KYC flow. Purely presentational.

const STEPS = ['Aadhaar', 'Address', 'PAN', 'Linkage', 'Upload', 'Review', 'Submit'];

export default function Stepper({ currentStep }) {
  // currentStep: 1-5 (maps to the 5 visible stages after login/OTP)
  return (
    <div className="stepper">
      {STEPS.map((label, idx) => {
        const stepNum = idx + 1;
        const state = stepNum < currentStep ? 'done' : stepNum === currentStep ? 'active' : '';
        return (
          <div className={`step ${state}`} key={label}>
            <div className="step-circle">{stepNum}</div>
            <div className="step-label">{label}</div>
          </div>
        );
      })}
    </div>
  );
}
