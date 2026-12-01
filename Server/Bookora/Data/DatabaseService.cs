using System;
using System.Collections.Generic;
using System.Data;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

namespace Bookora.Api.Data;

public sealed class DatabaseService(IConfiguration configuration)
{
    private static string? _cachedWorkingConnectionString;

    public static string ResolveConnectionString(IConfiguration configuration)
    {
        if (!string.IsNullOrEmpty(_cachedWorkingConnectionString))
            return _cachedWorkingConnectionString;

        var configured = configuration.GetConnectionString("DefaultConnection")
            ?? configuration.GetConnectionString("Bookora");

        var candidates = new List<string>();
        if (!string.IsNullOrWhiteSpace(configured))
            candidates.Add(configured);

        candidates.Add(@"Server=.\MSSQLSERVER01;Database=BookoraDB;Trusted_Connection=True;TrustServerCertificate=True;Connect Timeout=3;");
        candidates.Add(@"Server=localhost\MSSQLSERVER01;Database=BookoraDB;Trusted_Connection=True;TrustServerCertificate=True;Connect Timeout=3;");
        candidates.Add(@"Server=HOAI\MSSQLSERVER01;Database=BookoraDB;Trusted_Connection=True;TrustServerCertificate=True;Connect Timeout=3;");
        candidates.Add(@"Server=(local);Database=BookoraDB;Trusted_Connection=True;TrustServerCertificate=True;Connect Timeout=3;");
        candidates.Add(@"Server=localhost;Database=BookoraDB;Trusted_Connection=True;TrustServerCertificate=True;Connect Timeout=3;");
        candidates.Add(@"Server=.;Database=BookoraDB;Trusted_Connection=True;TrustServerCertificate=True;Connect Timeout=3;");

        foreach (var cs in candidates.Distinct())
        {
            try
            {
                using var testConn = new SqlConnection(cs);
                testConn.Open();
                _cachedWorkingConnectionString = cs;
                Console.WriteLine($"[DatabaseService] Kết nối thành công tới SQL Server: {cs}");
                return cs;
            }
            catch
            {
                // Thử server tiếp theo
            }
        }

        return configured ?? candidates[0];
    }

    private string ConnectionString => _cachedWorkingConnectionString ??= ResolveConnectionString(configuration);

    public async Task<SqlConnection> OpenConnectionAsync(CancellationToken cancellationToken = default)
    {
        var connection = new SqlConnection(ConnectionString);
        await connection.OpenAsync(cancellationToken);
        return connection;
    }

    public static string TranslateSql(string sql)
    {
        if (string.IsNullOrWhiteSpace(sql)) return sql;

        // Chuyển đổi LIMIT n trong MySQL / PostgreSQL sang T-SQL hợp lệ
        var translated = Regex.Replace(
            sql,
            @"LIMIT\s+(\d+)",
            match =>
            {
                var n = match.Groups[1].Value;
                var prefix = sql.Substring(0, match.Index);
                if (Regex.IsMatch(prefix, @"ORDER\s+BY", RegexOptions.IgnoreCase))
                {
                    return $"OFFSET 0 ROWS FETCH NEXT {n} ROWS ONLY";
                }
                return $"ORDER BY (SELECT NULL) OFFSET 0 ROWS FETCH NEXT {n} ROWS ONLY";
            },
            RegexOptions.IgnoreCase);

        // Chuyển đổi dấu backtick ` sang dấu ngoặc vuông hoặc nháy kép T-SQL
        translated = translated.Replace('`', '"');

        // Chuyển đổi hàm LAST_INSERT_ID() trong MySQL sang @@IDENTITY trong SQL Server
        translated = Regex.Replace(translated, @"LAST_INSERT_ID\(\)", "ISNULL(@@IDENTITY, 0)", RegexOptions.IgnoreCase);

        // Chuyển đổi hàm NOW() trong MySQL sang GETDATE() trong SQL Server
        translated = Regex.Replace(translated, @"\bNOW\(\)", "GETDATE()", RegexOptions.IgnoreCase);

        return translated;
    }

    public async Task<List<Dictionary<string, object?>>> QueryAsync(
        string sql,
        CancellationToken cancellationToken = default,
        params SqlParameter[] parameters)
    {
        try
        {
            var tSql = TranslateSql(sql);
            await using var connection = await OpenConnectionAsync(cancellationToken);
            await using var command = new SqlCommand(tSql, connection);
            command.Parameters.AddRange(parameters);
            await using var reader = await command.ExecuteReaderAsync(cancellationToken);
            var rows = new List<Dictionary<string, object?>>();

            while (await reader.ReadAsync(cancellationToken))
            {
                var row = new Dictionary<string, object?>(StringComparer.OrdinalIgnoreCase);
                for (var index = 0; index < reader.FieldCount; index++)
                {
                    if (await reader.IsDBNullAsync(index, cancellationToken))
                    {
                        row[reader.GetName(index)] = null;
                    }
                    else
                    {
                        var val = reader.GetValue(index);
                        row[reader.GetName(index)] = val is bool b ? (b ? 1 : 0) : val;
                    }
                }
                rows.Add(row);
            }

            return rows;
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[DatabaseService Error] SQL Server lỗi truy vấn: {ex.Message}");
            throw;
        }
    }

    public async Task<int> ExecuteAsync(
        string sql,
        CancellationToken cancellationToken = default,
        params SqlParameter[] parameters)
    {
        try
        {
            var tSql = TranslateSql(sql);
            await using var connection = await OpenConnectionAsync(cancellationToken);
            await using var command = new SqlCommand(tSql, connection);
            command.Parameters.AddRange(parameters);
            return await command.ExecuteNonQueryAsync(cancellationToken);
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[DatabaseService Error] SQL Server lỗi thực thi: {ex.Message}");
            throw;
        }
    }

    public async Task<T?> ScalarAsync<T>(
        string sql,
        CancellationToken cancellationToken = default,
        params SqlParameter[] parameters)
    {
        try
        {
            var tSql = TranslateSql(sql);
            await using var connection = await OpenConnectionAsync(cancellationToken);
            await using var command = new SqlCommand(tSql, connection);
            command.Parameters.AddRange(parameters);
            var value = await command.ExecuteScalarAsync(cancellationToken);
            if (value is null or DBNull) return default;
            return (T)Convert.ChangeType(value, Nullable.GetUnderlyingType(typeof(T)) ?? typeof(T));
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[DatabaseService Error] SQL Server lỗi ExecuteScalar: {ex.Message}");
            throw;
        }
    }

    public static SqlParameter P(string name, object? value) =>
        new(name.StartsWith("@") ? name : "@" + name, value ?? DBNull.Value);

    public static object? Value(Dictionary<string, object?> values, string name, object? fallback = null) =>
        values.TryGetValue(name, out var value) ? value : fallback;

    public static string Text(Dictionary<string, object?> values, string name, string fallback = "") =>
        Convert.ToString(Value(values, name, fallback)) ?? fallback;

    public static int Int(Dictionary<string, object?> values, string name, int fallback = 0) =>
        int.TryParse(Text(values, name), out var value) ? value : fallback;

    public static long Long(Dictionary<string, object?> values, string name, long fallback = 0) =>
        long.TryParse(Text(values, name), out var value) ? value : fallback;

    public static decimal Decimal(Dictionary<string, object?> values, string name, decimal fallback = 0) =>
        decimal.TryParse(Text(values, name), System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var value) ? value : (decimal.TryParse(Text(values, name), out var v2) ? v2 : fallback);

    public static bool Bool(Dictionary<string, object?> values, string name, bool fallback = false)
    {
        var val = Value(values, name);
        if (val is bool b) return b;
        if (val is int i) return i != 0;
        return bool.TryParse(Text(values, name), out var parsed) ? parsed : fallback;
    }
}
