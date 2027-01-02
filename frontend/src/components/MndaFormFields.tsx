import {
  MAX_EFFECTIVE_DATE,
  MIN_EFFECTIVE_DATE,
  type FormErrors,
  type MndaForm,
  type PartyDetails,
  type PartyKey,
} from "@/lib/mnda/form";
import { US_STATES } from "@/lib/mnda/usStates";
import { SelectField, TermField, TextAreaField, TextField } from "./fields";

interface Props {
  form: MndaForm;
  errors: FormErrors;
  onChange: (changes: Partial<MndaForm>) => void;
}

function PartyFields({ title, party, form, errors, onChange }: Props & { title: string; party: PartyKey }) {
  const bind = (field: keyof PartyDetails) => ({
    value: form[party][field],
    error: errors[`${party}.${field}`],
    onChange: (value: string) => onChange({ [party]: { ...form[party], [field]: value } }),
  });
  return (
    <fieldset className="space-y-4">
      <legend className="mb-3 text-lg font-semibold text-brand-navy">{title}</legend>
      <TextField label="Company" {...bind("company")} />
      <TextField label="Signatory name" {...bind("signatoryName")} />
      <TextField label="Signatory title" {...bind("signatoryTitle")} />
      <TextAreaField label="Notice address" hint="Email or postal address" {...bind("noticeAddress")} />
    </fieldset>
  );
}

export function MndaFormFields(props: Props) {
  const { form, errors, onChange } = props;
  return (
    <div className="space-y-8">
      <fieldset className="space-y-4">
        <legend className="mb-3 text-lg font-semibold text-brand-navy">Agreement</legend>
        <TextAreaField
          label="Purpose"
          hint="How Confidential Information may be used"
          value={form.purpose}
          error={errors.purpose}
          onChange={(purpose) => onChange({ purpose })}
        />
        <TextField
          type="date"
          min={MIN_EFFECTIVE_DATE}
          max={MAX_EFFECTIVE_DATE}
          label="Effective date"
          value={form.effectiveDate}
          error={errors.effectiveDate}
          onChange={(effectiveDate) => onChange({ effectiveDate })}
        />
        <TermField
          legend="MNDA term"
          isFixed={form.mndaTerm === "fixed"}
          onFixedChange={(isFixed) => onChange({ mndaTerm: isFixed ? "fixed" : "untilTerminated" })}
          years={form.mndaTermYears}
          onYearsChange={(mndaTermYears) => onChange({ mndaTermYears })}
          alternativeLabel="Until terminated"
          error={errors.mndaTermYears}
        />
        <TermField
          legend="Term of confidentiality"
          isFixed={form.confidentialityTerm === "fixed"}
          onFixedChange={(isFixed) => onChange({ confidentialityTerm: isFixed ? "fixed" : "perpetual" })}
          years={form.confidentialityTermYears}
          onYearsChange={(confidentialityTermYears) => onChange({ confidentialityTermYears })}
          alternativeLabel="In perpetuity"
          error={errors.confidentialityTermYears}
        />
        <SelectField
          label="Governing law"
          placeholder="Select a state"
          options={US_STATES}
          value={form.governingLaw}
          error={errors.governingLaw}
          onChange={(governingLaw) => onChange({ governingLaw })}
        />
        <TextField
          label="Jurisdiction"
          hint="City or county and state whose courts hear disputes, e.g. New Castle, DE"
          value={form.jurisdiction}
          error={errors.jurisdiction}
          onChange={(jurisdiction) => onChange({ jurisdiction })}
        />
        <TextAreaField
          label="Modifications (optional)"
          hint="Any changes to the Standard Terms"
          value={form.modifications}
          error={errors.modifications}
          onChange={(modifications) => onChange({ modifications })}
        />
      </fieldset>
      <PartyFields title="Party 1" party="party1" {...props} />
      <PartyFields title="Party 2" party="party2" {...props} />
    </div>
  );
}
