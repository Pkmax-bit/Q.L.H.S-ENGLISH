import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigationType, useSearchParams } from 'react-router-dom'
import { Search, SearchX } from 'lucide-react'
import coursesService from '../services/courses.service'
import Button from '../components/common/Button'
import EmptyState from '../components/common/EmptyState'
import Foliage from '../components/storefront/Foliage'
import StorefrontLayout from '../components/storefront/StorefrontLayout'
import { CourseGrid, CourseGridSkeleton, LoadError } from '../components/storefront/CourseBits'
import { filterCourses, optionsOf } from '../components/storefront/courseUtils'
import { useLoad } from '../components/storefront/useLoad'

function FilterSelect({ label, value, onChange, children, className = '' }) {
  return (
    <label className={className}>
      <span className="mb-1 block text-sm font-semibold text-slate-700">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="sf-field">
        {children}
      </select>
    </label>
  )
}

export default function CoursesPage() {
  const { data, loading, error, reload } = useLoad(coursesService.getAll)
  const [params, setParams] = useSearchParams()
  const courses = useMemo(() => data || [], [data])

  // Router cập nhật URL trong transition, nên ô nhập phải có state riêng để không rớt chữ khi gõ nhanh.
  const urlQuery = params.get('q') || ''
  const [query, setQuery] = useState(urlQuery)
  const { key: locationKey } = useLocation()
  const navigationType = useNavigationType()
  useEffect(() => {
    if (navigationType !== 'REPLACE') setQuery(urlQuery)
  }, [locationKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const filters = {
    q: query,
    level: params.get('trinh-do') || '',
    category: params.get('chu-de') || '',
    sort: params.get('sap-xep') || '',
  }
  const visible = filterCourses(courses, filters)
  const filtering = Boolean(filters.q || filters.level || filters.category)

  // replace: gõ tìm kiếm không được chất đầy nút Quay lại của trình duyệt
  const setFilter = (key) => (value) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true }
    )

  const clearFilters = () => {
    setQuery('')
    setParams({}, { replace: true })
  }

  // Giữ giá trị đang lọc trong danh sách kể cả khi không còn khóa nào thuộc nhóm đó
  const optionList = (key, current) =>
    [...new Set([...optionsOf(courses, key), ...(current ? [current] : [])])].map((value) => (
      <option key={value} value={value}>
        {value}
      </option>
    ))

  return (
    <StorefrontLayout title="Khóa học">
      <div className="sf-meadow absolute inset-x-0 top-0 h-80">
        <Foliage layers={['trees', 'branch-corner']} falling="edges" />
      </div>
      <div className="relative mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
        <h1 className="text-4xl font-semibold">Khóa học</h1>
        <p className="mt-2 text-lg">Chọn theo trình độ, chủ đề hoặc học phí. Bấm vào khóa để xem lộ trình.</p>

        <search className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-[2fr_1fr_1fr_1fr]">
          <label className="col-span-2 lg:col-span-1">
            <span className="mb-1 block text-sm font-semibold text-slate-700">Tìm khóa học</span>
            <span className="relative block">
              <Search className="absolute left-3.5 top-3.5 h-5 w-5 text-slate-600" aria-hidden />
              <input
                type="search"
                value={filters.q}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setFilter('q')(e.target.value)
                }}
                placeholder="Ví dụ: giao tiếp, TOEIC"
                className="sf-field pl-11"
              />
            </span>
          </label>
          <FilterSelect label="Trình độ" value={filters.level} onChange={setFilter('trinh-do')}>
            <option value="">Tất cả</option>
            {optionList('level', filters.level)}
          </FilterSelect>
          <FilterSelect label="Chủ đề" value={filters.category} onChange={setFilter('chu-de')}>
            <option value="">Tất cả</option>
            {optionList('category', filters.category)}
          </FilterSelect>
          <FilterSelect
            label="Sắp xếp"
            value={filters.sort}
            onChange={setFilter('sap-xep')}
            className="col-span-2 lg:col-span-1"
          >
            <option value="">Trung tâm gợi ý</option>
            <option value="gia-tang">Giá thấp đến cao</option>
            <option value="gia-giam">Giá cao đến thấp</option>
          </FilterSelect>
        </search>

        <div className="mt-8">
          {loading ? (
            <CourseGridSkeleton />
          ) : error ? (
            <LoadError error={error} onRetry={reload} />
          ) : (
            <>
              <p role="status" className="mb-4 text-slate-600">
                {visible.length > 0 && (filtering ? `Tìm thấy ${visible.length} khóa` : `${visible.length} khóa đang mở`)}
              </p>
              {visible.length > 0 ? (
                <CourseGrid courses={visible} />
              ) : filtering ? (
                <EmptyState
                  icon={SearchX}
                  message="Chưa có khóa nào khớp. Bạn thử từ khác hoặc bỏ bớt điều kiện lọc."
                  action={
                    <Button variant="outline" className="min-h-11" onClick={clearFilters}>
                      Xóa bộ lọc
                    </Button>
                  }
                />
              ) : (
                <EmptyState message="Trung tâm đang chuẩn bị khóa mới. Bạn quay lại xem sau ít hôm nhé." />
              )}
            </>
          )}
        </div>
      </div>
    </StorefrontLayout>
  )
}
