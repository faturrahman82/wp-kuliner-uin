param(
    [Parameter(Mandatory=$true)][string]$Nama,
    [Parameter(Mandatory=$true)][ValidateSet("admin","penilai","pimpinan")][string]$Peran
)
$secret = Read-Host "Kata sandi akun (minimal 10 karakter)" -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
try {
    $env:APP_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    node "$PSScriptRoot\setup.js" account $Nama $Peran
    $code = $LASTEXITCODE
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    Remove-Item Env:APP_PASSWORD -ErrorAction SilentlyContinue
}
exit $code
