import { useRef, useState } from 'react'
import { Copy, KeyRound } from 'lucide-react'
import Button from '../common/Button'
import Input from '../common/Input'
import Modal from '../common/Modal'
import { useToast } from '../../context/ToastContext'
import { formatCurrency } from '../../utils/formatCurrency'
import courseAdminService from '../../services/courseAdmin.service'
import ActionDialog from './ActionDialog'
import { errorMessage, studentMessage } from './courseHelpers'

function useOrderAction(action, { onDone, onFailed }) {
  const [note, setNote] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const submit = async () => {
    setLoading(true)
    setError('')
    try {
      const { data: body } = await action(note.trim() ? { admin_note: note.trim() } : {})
      onDone(body.data)
    } catch (err) {
      // Mất mạng giữa chừng thì không biết máy chủ đã xử lý chưa.
      const unsure = err.response ? '' : ' Đơn này có thể đã được xử lý, hãy xem lại danh sách trước khi bấm tiếp.'
      setError(errorMessage(err) + unsure)
      setLoading(false)
      onFailed()
    }
  }

  return { note, setNote, loading, error, submit }
}

function OrderFacts({ order }) {
  const facts = [
    ['Mã đơn', order.code],
    ['Học viên', order.full_name],
    ['Khóa học', order.course?.title],
  ]
  return (
    <dl className="space-y-2 rounded-xl bg-primary-50 p-4">
      {facts.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4">
          <dt className="shrink-0 text-slate-600">{label}</dt>
          <dd className="text-right font-medium text-slate-900">{value}</dd>
        </div>
      ))}
      <div className="flex items-baseline justify-between gap-4 border-t border-primary-200 pt-2">
        <dt className="text-slate-600">Số tiền</dt>
        <dd className="text-xl font-semibold tabular-nums text-primary-800">{formatCurrency(order.amount)}</dd>
      </div>
    </dl>
  )
}

export function ConfirmOrderDialog({ order, onClose, onDone, onFailed }) {
  const { note, setNote, loading, error, submit } = useOrderAction(
    (data) => courseAdminService.confirmOrder(order.id, data),
    { onDone, onFailed }
  )
  return (
    <ActionDialog
      title="Đã nhận đủ tiền?"
      confirmLabel="Xác nhận đã nhận tiền"
      onClose={onClose}
      onConfirm={submit}
      loading={loading}
      error={error}
    >
      <p>Hãy đối chiếu với tài khoản ngân hàng. Sau khi xác nhận, học viên được thêm vào lớp ngay.</p>
      <OrderFacts order={order} />
      <Input
        label="Ghi chú (không bắt buộc)"
        aria-label="Ghi chú"
        placeholder="Ví dụ: nhận qua Vietcombank lúc 9h"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
    </ActionDialog>
  )
}

export function CancelOrderDialog({ order, onClose, onDone, onFailed }) {
  const { success } = useToast()
  const { note, setNote, loading, error, submit } = useOrderAction(
    (data) => courseAdminService.cancelOrder(order.id, data),
    {
      onFailed,
      onDone: () => {
        success(`Đã hủy đơn ${order.code}`)
        onDone()
      },
    }
  )
  return (
    <ActionDialog
      title="Hủy đơn này?"
      confirmLabel="Hủy đơn"
      cancelLabel="Giữ lại đơn"
      variant="danger"
      onClose={onClose}
      onConfirm={submit}
      loading={loading}
      error={error}
    >
      <OrderFacts order={order} />
      <Input
        type="textarea"
        rows={3}
        label="Lý do hủy (không bắt buộc)"
        aria-label="Lý do hủy"
        placeholder="Ví dụ: khách đổi ý, đặt trùng đơn"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
    </ActionDialog>
  )
}

export function StudentAccountDialog({ order, result, onClose }) {
  const { student, temp_password: tempPassword } = result
  const messageRef = useRef(null)
  const [copyState, setCopyState] = useState('idle') // idle | copied | failed
  const [warned, setWarned] = useState(false)
  const message = studentMessage({
    student,
    tempPassword,
    courseTitle: order.course?.title,
    loginUrl: `${window.location.origin}/login`,
  })

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message)
      setCopyState('copied')
      setWarned(false)
    } catch {
      messageRef.current.select()
      setCopyState('failed')
    }
  }

  // Mật khẩu chỉ có ở đây, nên lần đóng đầu tiên khi chưa sao chép sẽ bị chặn lại để nhắc.
  const close = () => {
    if (tempPassword && copyState !== 'copied' && !warned) setWarned(true)
    else onClose()
  }

  return (
    <Modal
      isOpen
      onClose={close}
      title="Đã xác nhận, học viên vào lớp được rồi"
      footer={
        <>
          <Button variant="outline" onClick={close}>
            {warned ? 'Vẫn đóng' : 'Đóng'}
          </Button>
          <Button icon={Copy} onClick={copy}>
            {copyState === 'copied' ? 'Đã sao chép' : 'Sao chép lời nhắn'}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm text-slate-700">
        {tempPassword ? (
          <>
            <dl className="space-y-2 rounded-xl bg-primary-50 p-4">
              <div>
                <dt className="text-slate-600">Email đăng nhập</dt>
                <dd className="break-all font-semibold text-slate-900">{student.email}</dd>
              </div>
              <div>
                <dt className="text-slate-600">Mật khẩu tạm</dt>
                <dd className="break-all font-mono text-lg font-semibold text-slate-900">{tempPassword}</dd>
              </div>
            </dl>
            <p className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0" />
              Mật khẩu này chỉ hiện một lần. Hãy gửi cho học viên trước khi đóng.
            </p>
          </>
        ) : (
          <p className="rounded-xl bg-primary-50 p-4">
            {student.full_name} đã có tài khoản <strong className="break-all">{student.email}</strong>. Học viên đăng
            nhập bằng mật khẩu đang dùng, không có mật khẩu mới.
          </p>
        )}

        <Input
          ref={messageRef}
          type="textarea"
          rows={7}
          readOnly
          label="Lời nhắn gửi học viên"
          aria-label="Lời nhắn gửi học viên"
          value={message}
        />

        <div aria-live="polite">
          {copyState === 'copied' && (
            <p className="text-emerald-700">Đã sao chép. Bạn dán vào Zalo hoặc email của học viên nhé.</p>
          )}
          {copyState === 'failed' && (
            <p className="text-red-700">
              Trình duyệt không cho sao chép tự động. Lời nhắn đã được bôi đen, hãy sao chép bằng tay.
            </p>
          )}
          {warned && (
            <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-red-800">
              Bạn chưa sao chép. Đóng bây giờ thì không xem lại được mật khẩu này nữa.
            </p>
          )}
        </div>
      </div>
    </Modal>
  )
}
