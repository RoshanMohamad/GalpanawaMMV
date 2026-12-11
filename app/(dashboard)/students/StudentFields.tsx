import { Field, inputClass } from "@/components/ui";

type Values = {
  admissionNo?: string;
  fullName?: string;
  nameWithInitials?: string;
  nic?: string | null;
  dob?: string;
  gender?: string;
  religion?: string | null;
  admissionDate?: string;
  address?: string | null;
};

/** Shared by Add and Edit student. Dates are "YYYY-MM-DD" strings for <input type="date">. */
export function StudentFields({ v = {} }: { v?: Values }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Admission number" name="admissionNo">
        <input id="admissionNo" name="admissionNo" defaultValue={v.admissionNo} className={inputClass} required />
      </Field>
      <Field label="Gender" name="gender">
        <select id="gender" name="gender" defaultValue={v.gender ?? ""} className={inputClass} required>
          <option value="" disabled>
            Choose…
          </option>
          <option value="MALE">Male</option>
          <option value="FEMALE">Female</option>
        </select>
      </Field>
      <Field label="Full name" name="fullName">
        <input id="fullName" name="fullName" defaultValue={v.fullName} className={inputClass} required />
      </Field>
      <Field label="Name with initials" name="nameWithInitials">
        <input id="nameWithInitials" name="nameWithInitials" defaultValue={v.nameWithInitials} className={inputClass} required />
      </Field>
      <Field label="Date of birth" name="dob">
        <input id="dob" name="dob" type="date" defaultValue={v.dob} className={inputClass} required />
      </Field>
      <Field label="Date of admission" name="admissionDate">
        <input id="admissionDate" name="admissionDate" type="date" defaultValue={v.admissionDate} className={inputClass} required />
      </Field>
      <Field label="NIC (optional)" name="nic" hint="Most students have none — NICs are issued at 16+.">
        <input id="nic" name="nic" defaultValue={v.nic ?? ""} className={inputClass} placeholder="200512345678 or 851234567V" />
      </Field>
      <Field label="Religion (optional)" name="religion">
        <input id="religion" name="religion" defaultValue={v.religion ?? ""} className={inputClass} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Address (optional)" name="address">
          <input id="address" name="address" defaultValue={v.address ?? ""} className={inputClass} />
        </Field>
      </div>
    </div>
  );
}

export const isoDate = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : "");
