const PAGE = 1000;

/** PostgREST trả tối đa 1000 dòng một lần, cộng tiền hay đếm mà thiếu trang là sai số. */
const fetchAll = async (buildQuery) => {
  const rows = [];
  for (;;) {
    const { data, error } = await buildQuery().order('id').range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
};

module.exports = fetchAll;
