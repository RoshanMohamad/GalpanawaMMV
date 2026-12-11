import { Field, inputClass } from "@/components/ui";

type Values = {
  staffNo?: string;
  fullName?: string;
  nameWithInitials?: string | null;
  nic?: string;
  dob?: string;
  gender?: string;
  type?: string;
  serviceGrade?: string | null;
  phone?: string | null;
  firstAppointmentDate?: string;
  joinedSchoolDate?: string;
};

export function StaffFields({ v = {} }: { v?: Values }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Staff number" name="staffNo">
        <input id="staffNo" name="staffNo" defaultValue={v.staffNo} className={inputClass} required />
      </Field>
      <Field label="Type" name="type">
        <select id="type" name="type" defaultValue={v.type ?? "TEACHING"} className={inputClass}>
          <option value="TEACHING">Teaching</option>
          <option value="NON_TEACHING">Non-teaching</option>
        </select>
      </Field>
      <Field label="Full name" name="fullName">
        <input id="fullName" name="fullName" defaultValue={v.fullName} className={inputClass} required />
      </Field>
      <Field label="Name with initials" name="nameWithInitials">
        <input id="nameWithInitials" name="nameWithInitials" defaultValue={v.nameWithInitials ?? ""} className={inputClass} />
      </Field>
      <Field label="NIC" name="nic">
        <input id="nic" name="nic" defaultValue={v.nic} className={inputClass} required />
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
      <Field label="Date of birth" name="dob">
        <input id="dob" name="dob" type="date" defaultValue={v.dob} className={inputClass} />
      </Field>
      <Field label="Service grade" name="serviceGrade" hint="e.g. SLTS Class II, SLEAS III">
        <input id="serviceGrade" name="serviceGrade" defaultValue={v.serviceGrade ?? ""} className={inputClass} />
      </Field>
      <Field label="First appointment" name="firstAppointmentDate">
        <input id="firstAppointmentDate" name="firstAppointmentDate" type="date" defaultValue={v.firstAppointmentDate} className={inputClass} />
      </Field>
      <Field label="Joined this school" name="joinedSchoolDate">
        <input id="joinedSchoolDate" name="joinedSchoolDate" type="date" defaultValue={v.joinedSchoolDate} className={inputClass} />
      </Field>
      <Field label="Phone" name="phone">
        <input id="phone" name="phone" inputMode="tel" defaultValue={v.phone ?? ""} className={inputClass} />
      </Field>
    </div>
  );
}
