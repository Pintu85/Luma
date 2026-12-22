/** The server's password rules (8+ characters, a lowercase letter, a number), shown as the user types. */
export function passwordChecks(password: string) {
  return [
    { label: '8+ characters', ok: password.length >= 8 },
    { label: 'A lowercase letter', ok: /[a-z]/.test(password) },
    { label: 'A number', ok: /\d/.test(password) },
  ];
}

export function PasswordRules({ password }: { password: string }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px]">
      {passwordChecks(password).map((check) => (
        <li key={check.label} className={check.ok ? 'font-semibold text-emerald-600 dark:text-emerald-400' : 'text-muted'}>
          {check.ok ? '✓' : '•'} {check.label}
        </li>
      ))}
    </ul>
  );
}
