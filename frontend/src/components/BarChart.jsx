export default function BarChart({ data }) {
    const entries = Object.entries(data || {})
    const max = Math.max(1, ...entries.map(([, v]) => v))
    return (
        <div className="space-y-2">
            {entries.map(([label, value]) => (
                <div key={label}>
                    <div className="flex justify-between text-sm mb-1">
                        <span>{label}</span>
                        <span>{value}</span>
                    </div>
                    <div className="h-2 bg-gray-200 rounded">
                        <div className="h-2 bg-blue-500 rounded" style={{ width: `${(value / max) * 100}%` }} />
                    </div>
                </div>
            ))}
        </div>
    )
}


