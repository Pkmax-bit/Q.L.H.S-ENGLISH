import { useState, useContext, useCallback } from 'react'
import { Plus, Download, FlaskConical } from 'lucide-react'
import Table from '../common/Table'
import Button from '../common/Button'
import StatusBadge from '../common/StatusBadge'
import ConfirmDialog from '../common/ConfirmDialog'
import AssignmentForm from './AssignmentForm'
import AssignmentDetail from './AssignmentDetail'
import TakeAssignment from '../student/TakeAssignment'
import TakeToeicListening from '../student/TakeToeicListening'
import { useFetch } from '../../hooks/useFetch'
import { useExcelExport } from '../../hooks/useExcelExport'
import { useAuth } from '../../hooks/useAuth'
import { ToastContext } from '../../context/ToastContext'
import assignmentsService from '../../services/assignments.service'
import { formatDate } from '../../utils/formatDate'
import { unwrapApiPayload } from '../../utils/assignmentHelpers'
import { shouldUseTakeToeicListeningShell } from '../../utils/toeicListening'

const typeBadgeMap = {
  essay: { bg: 'bg-purple-100', text: 'text-purple-700', label: 'Tự luận' },
  multiple_choice: { bg: 'bg-amber-100', text: 'text-amber-800', label: 'Trắc nghiệm' },
  mixed: { bg: 'bg-amber-100', text: 'text-amber-700', label: 'Hỗn hợp' },
  toeic_listening: { bg: 'bg-indigo-100', text: 'text-indigo-800', label: 'TOEIC Listening' },
  toeic_lr: { bg: 'bg-teal-100', text: 'text-teal-900', label: 'TOEIC Nghe & Đọc' },
  toeic_four_skills: { bg: 'bg-fuchsia-100', text: 'text-fuchsia-900', label: 'TOEIC 4 kỹ năng' },
}

function TypeBadge({ type }) {
  const style = typeBadgeMap[type] || typeBadgeMap.essay
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${style.bg} ${style.text}`}>
      {style.label}
    </span>
  )
}

export default function AssignmentList() {
  const [showForm, setShowForm] = useState(false)
  const [showDetail, setShowDetail] = useState(false)
  const [showDelete, setShowDelete] = useState(false)
  const [selected, setSelected] = useState(null)
  const [deleting, setDeleting] = useState(false)
  /** Khi khác null → render component "Làm bài" ở chế độ xem trước (không lưu). */
  const [previewAssignment, setPreviewAssignment] = useState(null)
  const { success, error: showError } = useContext(ToastContext)
  const { exportToExcel } = useExcelExport()
  const { user } = useAuth()

  const isAdmin = user?.role === 'admin'
  const isTeacher = user?.role === 'teacher'

  const fetchAssignments = useCallback(() => assignmentsService.getAll(), [])
  const { data: assignments, loading, execute: reload } = useFetch(fetchAssignments)

  const assignmentList = Array.isArray(assignments) ? assignments : assignments?.assignments || []

  const columns = [
    { key: 'title', label: 'Tiêu đề' },
    {
      key: 'class',
      label: 'Lớp học',
      accessor: (row) => row.class?.name || row.class_name || '—',
    },
    {
      key: 'lesson',
      label: 'Bài học',
      accessor: (row) => row.lesson?.title || row.lesson_title || '—',
    },
    {
      key: 'assignment_type',
      label: 'Loại',
      render: (row) => <TypeBadge type={row.assignment_type} />,
    },
    {
      key: 'total_points',
      label: 'Tổng điểm',
      accessor: (row) => row.total_points ?? '—',
    },
    {
      key: 'due_date',
      label: 'Hạn nộp',
      accessor: (row) => formatDate(row.due_date) || '—',
    },
    {
      key: 'is_published',
      label: 'Xuất bản',
      render: (row) => (
        <StatusBadge
          status={row.is_published ? 'active' : 'inactive'}
          label={row.is_published ? 'Đã xuất bản' : 'Nháp'}
        />
      ),
    },
  ]

  const handleEdit = (assignment) => {
    assignmentsService.getById(assignment.id).then((res) => {
      const data = unwrapApiPayload(res)
      setSelected(data || assignment)
      setShowForm(true)
    }).catch(() => {
      setSelected(assignment)
      setShowForm(true)
    })
  }
  const handleDelete = (item) => { setSelected(item); setShowDelete(true) }
  const handleView = (assignment) => {
    assignmentsService.getById(assignment.id).then((res) => {
      const data = unwrapApiPayload(res)
      setSelected(data || assignment)
      setShowDetail(true)
    }).catch(() => {
      setSelected(assignment)
      setShowDetail(true)
    })
  }

  /** "Làm thử" từ hàng trong bảng — luôn nạp lại dữ liệu mới nhất từ API. */
  const handlePreviewFromRow = (assignment) => {
    assignmentsService
      .getById(assignment.id)
      .then((res) => {
        const data = unwrapApiPayload(res)
        const merged = {
          ...(assignment || {}),
          ...(data || {}),
          // Tránh mất assignment_type khi payload chi tiết không trùng khóa với hàng bảng
          assignment_type: data?.assignment_type ?? assignment?.assignment_type,
          questions: data?.questions ?? assignment?.questions,
        }
        if (!merged?.questions || merged.questions.length === 0) {
          showError('Bài tập chưa có câu hỏi để xem trước.')
          return
        }
        setPreviewAssignment(merged)
      })
      .catch(() => showError('Không tải được bài tập để xem trước.'))
  }

  /**
   * "Làm thử" từ AssignmentForm — KHÔNG đóng form; phủ overlay xem trước lên trên
   * để teacher không mất phần đang gõ khi quay lại.
   */
  const handlePreviewFromForm = (data) => {
    setPreviewAssignment(data)
  }

  const exitPreview = () => setPreviewAssignment(null)

  const confirmDelete = async () => {
    setDeleting(true)
    try {
      await assignmentsService.delete(selected.id)
      success('Xóa bài tập thành công')
      reload()
    } catch (err) {
      showError(err.response?.data?.message || 'Xóa bài tập thất bại')
    } finally {
      setDeleting(false)
      setShowDelete(false)
      setSelected(null)
    }
  }

  const handleExport = () => {
    const exportCols = [
      { key: 'title', header: 'Tiêu đề' },
      { key: 'class', header: 'Lớp học', accessor: (r) => r.class?.name || r.class_name || '' },
      { key: 'lesson', header: 'Bài học', accessor: (r) => r.lesson?.title || r.lesson_title || '' },
      { key: 'assignment_type', header: 'Loại' },
      { key: 'total_points', header: 'Tổng điểm' },
      { key: 'due_date', header: 'Hạn nộp', accessor: (r) => formatDate(r.due_date) || '' },
    ]
    exportToExcel(assignmentList, exportCols, 'danh-sach-bai-tap')
  }

  const renderPreviewOverlay = () => {
    if (!previewAssignment) return null
    const Comp = shouldUseTakeToeicListeningShell(previewAssignment)
      ? TakeToeicListening
      : TakeAssignment
    // Đặt z-index cao hơn Modal (z 180) để xem trước phủ lên cả AssignmentForm đang mở.
    return (
      <div className="fixed inset-0 z-[185] bg-gray-50 overflow-y-auto py-6">
        <Comp
          assignmentId={previewAssignment.id}
          previewAssignment={previewAssignment}
          onBack={exitPreview}
          onComplete={exitPreview}
        />
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Bài tập</h1>
          <p className="text-sm text-gray-500 mt-1">
            {isTeacher ? 'Bài tập các lớp bạn phụ trách' : 'Quản lý bài tập và câu hỏi'}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" icon={Download} onClick={handleExport}>
            Xuất Excel
          </Button>
          <Button icon={Plus} onClick={() => { setSelected(null); setShowForm(true) }}>
            Thêm bài tập
          </Button>
        </div>
      </div>

      <Table
        columns={columns}
        data={assignmentList}
        loading={loading}
        onEdit={handleEdit}
        onDelete={isAdmin ? handleDelete : undefined}
        onView={handleView}
        actions={(item) => (
          <button
            type="button"
            onClick={() => handlePreviewFromRow(item)}
            className="p-1.5 rounded-lg hover:bg-amber-100 text-amber-600 transition-colors"
            title="Làm thử (xem trước, không lưu)"
          >
            <FlaskConical className="h-4 w-4" />
          </button>
        )}
        searchPlaceholder="Tìm bài tập..."
        emptyMessage="Chưa có bài tập nào"
      />

      <AssignmentForm
        key={selected?.id != null ? String(selected.id) : 'new'}
        isOpen={showForm}
        onClose={() => { setShowForm(false); setSelected(null) }}
        assignment={selected}
        onSuccess={() => { setShowForm(false); setSelected(null); reload() }}
        onPreview={handlePreviewFromForm}
      />

      <AssignmentDetail
        isOpen={showDetail}
        onClose={() => { setShowDetail(false); setSelected(null) }}
        assignment={selected}
      />

      {isAdmin && (
        <ConfirmDialog
          isOpen={showDelete}
          onClose={() => { setShowDelete(false); setSelected(null) }}
          onConfirm={confirmDelete}
          loading={deleting}
          title="Xóa bài tập"
          message={`Bạn có chắc chắn muốn xóa bài tập "${selected?.title}"?`}
        />
      )}

      {renderPreviewOverlay()}
    </div>
  )
}
