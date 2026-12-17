import { useState } from 'react';
import type {
  Employee,
  EmployeeInput,
} from '../../domain/employees.ts';
import { EmployeeForm } from './EmployeeForm.tsx';
import './hr.css';

export default function EmployeesView({
  onRegister,
}: {
  onRegister: () => void;
}) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');

  // undefined = list, null = add, Employee = edit.
  const [editing, setEditing] = useState<
    Employee | null | undefined
  >(undefined);

  const query = search.trim().toLowerCase();

  const filtered = employees.filter(employee =>
    [
      employee.name,
      employee.employeeNumber,
      employee.department,
    ].some(value => value.toLowerCase().includes(query)),
  );

  async function save(input: EmployeeInput) {
    const duplicate = employees.some(employee =>
      employee.id !== editing?.id &&
      employee.employeeNumber.toLowerCase() ===
        input.employeeNumber.toLowerCase(),
    );

    if (duplicate) {
      throw new Error('Employee number already exists.');
    }

    if (editing) {
      const updated = { ...input, id: editing.id };

      setEmployees(current =>
        current.map(employee =>
          employee.id === updated.id ? updated : employee,
        ),
      );

      setNotice('Employee updated.');
    } else {
      const created = {
        ...input,
        id: crypto.randomUUID(),
      };

      setEmployees(current => [...current, created]);
      setNotice('Employee added.');
    }

    setEditing(undefined);
  }

  return (
    <main className="hr-page">
      <header className="hr-page__head">
        <div>
          <button
            type="button"
            className="inv-page__secondary"
            onClick={onRegister}
          >
            Back to register
          </button>

          <h1>Employees</h1>
          <p>Manage your team’s employee details.</p>
        </div>

        {editing === undefined && (
          <button
            type="button"
            className="inv-page__primary"
            onClick={() => {
              setNotice('');
              setEditing(null);
            }}
          >
            Add employee
          </button>
        )}
      </header>

      <p className="hr-page__preview">
        Development preview: use test details only.
        Records reset when you reload or leave this screen.
      </p>

      <p role="status" className="hr-page__notice">
        {notice}
      </p>

      {editing !== undefined ? (
        <section aria-label="Employee editor">
          <h2>{editing ? 'Edit employee' : 'Add employee'}</h2>

          <EmployeeForm
            key={editing?.id ?? 'new'}
            initial={editing ?? undefined}
            onSave={save}
            onCancel={() => setEditing(undefined)}
          />
        </section>
      ) : (
        <>
          <div className="hr-page__toolbar">
            <label htmlFor="employee-search">
              Search employees
            </label>

            <input
              id="employee-search"
              type="search"
              placeholder="Name, employee number or department"
              value={search}
              onChange={event => setSearch(event.target.value)}
            />

            <span>
              {filtered.length} of {employees.length} employees
            </span>
          </div>

          {employees.length === 0 ? (
            <section className="hr-page__empty">
              <h2>Your team starts here</h2>
              <p>Select Add employee to create your first record.</p>
            </section>
          ) : filtered.length === 0 ? (
            <section className="hr-page__empty">
              <h2>No matching employees</h2>
              <button
                type="button"
                className="inv-page__secondary"
                onClick={() => setSearch('')}
              >
                Clear search
              </button>
            </section>
          ) : (
            <div
              className="hr-page__table"
              role="region"
              aria-label="Employee list"
              tabIndex={0}
            >
              <table>
                <caption>Employee directory</caption>

                <thead>
                  <tr>
                    <th scope="col">Employee</th>
                    <th scope="col">Department</th>
                    <th scope="col">Job title</th>
                    <th scope="col">Status</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>

                <tbody>
                  {filtered.map(employee => (
                    <tr key={employee.id}>
                      <th scope="row">
                        {employee.name}
                        <small>{employee.employeeNumber}</small>
                      </th>

                      <td>{employee.department}</td>
                      <td>{employee.jobTitle}</td>
                      <td>{employee.active ? 'Active' : 'Inactive'}</td>

                      <td>
                        <button
                          type="button"
                          className="inv-page__secondary"
                          aria-label={`Edit ${employee.name}`}
                          onClick={() => {
                            setNotice('');
                            setEditing(employee);
                          }}
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </main>
  );
}