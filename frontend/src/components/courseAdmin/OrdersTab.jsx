import { useEffect, useRef, useState } from 'react'
import { CheckCircle, Mail, Phone, Receipt, SearchX } from 'lucide-react'
import clsx from 'clsx'
import Button from '../common/Button'
import EmptyState from '../common/EmptyState'
import LoadingSpinner from '../common/LoadingSpinner'
import Pagination from '../common/Pagination'
import SearchBar from '../common/SearchBar'
import StatusBadge from '../common/StatusBadge'
import Table from '../common/Table'
import { useDebounce } from '../../hooks/useDebounce'
import { useFetch } from '../../hooks/useFetch'
import { useIsNarrow } from '../../hooks/useIsNarrow'
import { formatCurrency } from '../../utils/formatCurrency'
import { formatDateTime } from '../../utils/formatDate'
import courseAdminService from '../../services/courseAdmin.service'
import { ErrorNote } from './ActionDialog'
import { CancelOrderDialog, ConfirmOrderDialog, StudentAccountDialog } from './OrderDialogs'

const PAGE_SIZE = 10

const FILTERS = [
  { key: 'pending', label: 'Chờ xác nhận' },
  { key: 'paid', label: 'Đã nhận tiền' },
  { key: 'cancelled', label: 'Đã hủy' },
  { key: '', label: 'Tất cả' },
]

const STATUS_LABELS = Object.fromEntries(FILTERS.map(({ key, label }) => [key, label]))

export default function OrdersTab({ onChanged }) {
  const [status, setStatus] = useState('pending')
  const [searchText, setSearchText] = useState('')
  const [page, setPage] = useState(1)
  const [dialog, setDialog] = useState(null) // { type: 'confirm' | 'cancel' | 'account', order, result? }
  const search = useDebounce(searchText.trim())
  const useCards = useIsNarrow('(max-width: 1279px)')

  // Gõ tìm nhanh thì phản hồi cũ có thể về sau; mọi lượt gọi cũ đều nhường kết quả cho lượt mới nhất.
  const latest = useRef(null)
  const { data, loading, error, execute } = useFetch(() => {
    const request = courseAdminService
      .getOrders({ status: status || undefined, search: search || undefined, page, limit: PAGE_SIZE })
      .then(({ data: body }) => ({ data: { orders: body.data, pagination: body.pagination } }))
    const settle = () => (latest.current === run ? request : latest.current)
    const run = request.then(settle, settle)
    latest.current = run
    return run
  }, [status, search, page])

  const orders = data?.orders ?? []
  const pagination = data?.pagination

  // Xử lý xong đơn cuối của trang cuối thì lùi về trang còn dữ liệu.
  useEffect(() => {
    if (pagination && page > 1 && page > pagination.totalPages) setPage(Math.max(1, pagination.totalPages))
  }, [pagination, page])

  const refresh = () => {
    execute().catch(() => {}) // lỗi đã hiện qua `error`
    onChanged().catch(() => {})
  }

  const changeFilter = (key) => {
    setStatus(key)
    setPage(1)
  }

  const actions = (order) =>
    order.status === 'pending' && (
      <>
        <Button size="sm" variant="ghost" className="min-h-10" onClick={() => setDialog({ type: 'cancel', order })}>
          Hủy đơn
        </Button>
        <Button
          size="sm"
          icon={CheckCircle}
          className="min-h-10 flex-1 xl:flex-none"
          onClick={() => setDialog({ type: 'confirm', order })}
        >
          Đã nhận tiền
        </Button>
      </>
    )

  const columns = [
    {
      key: 'code',
      label: 'Đơn hàng',
      sortable: false,
      render: (order) => (
        <>
          <p className="font-semibold text-primary-900">{order.code}</p>
          <p className="text-xs text-slate-500">{formatDateTime(order.created_at)}</p>
        </>
      ),
    },
    { key: 'customer', label: 'Học viên', sortable: false, render: (order) => <Customer order={order} /> },
    {
      key: 'course',
      label: 'Khóa học',
      sortable: false,
      render: (order) => (
        <>
          <p>{order.course?.title}</p>
          <Notes order={order} />
        </>
      ),
    },
    {
      key: 'amount',
      label: 'Số tiền',
      sortable: false,
      render: (order) => (
        <span className="whitespace-nowrap font-semibold tabular-nums">{formatCurrency(order.amount)}</span>
      ),
    },
    { key: 'status', label: 'Trạng thái', sortable: false, render: (order) => <OrderStatus order={order} /> },
  ]

  const renderList = () => {
    if (error) {
      return (
        <div className="space-y-3">
          <ErrorNote>Chưa tải được danh sách đơn: {error}</ErrorNote>
          <Button variant="outline" onClick={refresh}>
            Tải lại
          </Button>
        </div>
      )
    }
    if (!data) return <LoadingSpinner message="Đang tải đơn hàng..." />
    if (orders.length === 0) {
      return (
        <div className="app-card">
          {search ? (
            <EmptyState
              icon={SearchX}
              message={`Không tìm thấy "${search}" trong mục ${STATUS_LABELS[status].toLowerCase()}.`}
              action={
                status && (
                  <Button variant="outline" onClick={() => changeFilter('')}>
                    Tìm trong tất cả đơn
                  </Button>
                )
              }
            />
          ) : (
            <EmptyState
              icon={status === 'pending' ? CheckCircle : Receipt}
              message={
                status === 'pending' ? 'Không còn đơn nào chờ xác nhận.' : 'Chưa có đơn hàng nào trong mục này.'
              }
            />
          )}
        </div>
      )
    }
    if (!useCards) {
      return <Table columns={columns} data={orders} searchable={false} pageSize={PAGE_SIZE} actions={actions} />
    }
    return (
      <ul className="grid gap-3 md:grid-cols-2">
        {orders.map((order) => (
          <li
            key={order.id}
            className={clsx('app-card flex flex-col gap-3 p-4', order.status === 'pending' && 'outline-1 outline-amber-400')}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-primary-900">{order.code}</p>
                <p className="text-xs text-slate-500">{formatDateTime(order.created_at)}</p>
              </div>
              <OrderStatus order={order} />
            </div>
            <Customer order={order} />
            <div className="text-sm text-slate-700">
              <p>{order.course?.title}</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-primary-900">
                {formatCurrency(order.amount)}
              </p>
              <Notes order={order} />
            </div>
            {order.status === 'pending' && <div className="mt-auto flex gap-2">{actions(order)}</div>}
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row-reverse lg:items-center lg:justify-between">
        <div className="lg:w-80">
          <SearchBar
            value={searchText}
            onChange={(value) => {
              setSearchText(value)
              setPage(1)
            }}
            placeholder="Mã đơn, tên, số điện thoại, email"
          />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc theo trạng thái">
          {FILTERS.map(({ key, label }) => (
            <button
              key={label}
              type="button"
              aria-pressed={status === key}
              onClick={() => changeFilter(key)}
              className={clsx(
                'min-h-10 rounded-full border px-4 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
                status === key
                  ? 'border-primary-600 bg-primary-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-primary-300'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div aria-busy={loading} className={clsx('transition-opacity', loading && data && 'opacity-60')}>
        {renderList()}
      </div>

      {!error && pagination?.totalPages > 1 && (
        <div className="[&>div]:flex-wrap [&>div]:gap-2">
          <Pagination
            currentPage={page}
            totalPages={pagination.totalPages}
            totalItems={pagination.total}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}

      {dialog?.type === 'confirm' && (
        <ConfirmOrderDialog
          order={dialog.order}
          onClose={() => setDialog(null)}
          onFailed={refresh}
          onDone={(result) => {
            setDialog({ type: 'account', order: dialog.order, result })
            refresh()
          }}
        />
      )}
      {dialog?.type === 'cancel' && (
        <CancelOrderDialog
          order={dialog.order}
          onClose={() => setDialog(null)}
          onFailed={refresh}
          onDone={() => {
            setDialog(null)
            refresh()
          }}
        />
      )}
      {dialog?.type === 'account' && (
        <StudentAccountDialog order={dialog.order} result={dialog.result} onClose={() => setDialog(null)} />
      )}
    </div>
  )
}

function OrderStatus({ order }) {
  return <StatusBadge status={order.status} label={STATUS_LABELS[order.status]} className="whitespace-nowrap" />
}

function Customer({ order }) {
  return (
    <div className="min-w-0 text-sm">
      <p className="font-medium text-slate-900">{order.full_name}</p>
      <a href={`tel:${order.phone}`} className="flex items-center gap-1.5 py-0.5 text-primary-700 hover:underline">
        <Phone className="h-3.5 w-3.5 shrink-0" />
        {order.phone}
      </a>
      <a href={`mailto:${order.email}`} className="flex items-center gap-1.5 py-0.5 text-primary-700 hover:underline">
        <Mail className="h-3.5 w-3.5 shrink-0" />
        <span className="break-all">{order.email}</span>
      </a>
    </div>
  )
}

function Notes({ order }) {
  return (
    <div className="mt-1 space-y-0.5 break-words text-xs text-slate-600">
      {order.note && <p>Khách nhắn: {order.note}</p>}
      {order.admin_note && <p>Ghi chú của trung tâm: {order.admin_note}</p>}
      {order.paid_at && <p>Nhận tiền lúc {formatDateTime(order.paid_at)}</p>}
    </div>
  )
}
