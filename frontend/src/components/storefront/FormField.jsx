/** Ô nhập có nhãn, gợi ý và lỗi gắn đúng với ô để trình đọc màn hình đọc được. */
export default function FormField({ id, label, hint, error, as: Input = 'input', className = '', children, ...props }) {
  const describedBy = [hint && `${id}-goi-y`, error && `${id}-loi`].filter(Boolean).join(' ') || undefined
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold text-slate-800">
        {label}
      </label>
      {hint && (
        <p id={`${id}-goi-y`} className="-mt-1 mb-1.5 text-sm text-slate-600">
          {hint}
        </p>
      )}
      <div className="relative">
        <Input
          id={id}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={`sf-field ${className}`}
          {...props}
        />
        {children}
      </div>
      {error && (
        <p id={`${id}-loi`} className="mt-1.5 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}
