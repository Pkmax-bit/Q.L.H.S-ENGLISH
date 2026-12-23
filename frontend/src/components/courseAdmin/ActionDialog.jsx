import Modal from '../common/Modal'
import Button from '../common/Button'

/** Hộp thoại xác nhận với nút và lời văn riêng (ConfirmDialog chung chỉ dành cho việc xóa). */
export default function ActionDialog({
  title,
  onClose,
  onConfirm,
  confirmLabel,
  cancelLabel = 'Để sau',
  variant = 'primary',
  loading = false,
  error,
  children,
}) {
  const close = () => {
    if (!loading) onClose()
  }

  return (
    <Modal
      isOpen
      onClose={close}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={close} disabled={loading}>
            {cancelLabel}
          </Button>
          {onConfirm && (
            <Button variant={variant} onClick={onConfirm} loading={loading}>
              {error ? 'Thử lại' : confirmLabel}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4 text-sm text-slate-700">
        {children}
        {error && <ErrorNote>{error}</ErrorNote>}
      </div>
    </Modal>
  )
}

export function ErrorNote({ children }) {
  return (
    <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
      {children}
    </p>
  )
}
