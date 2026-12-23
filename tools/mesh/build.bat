@call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul
@cl /nologo /O2 /fp:fast /arch:AVX2 /EHsc /std:c++17 /utf-8 /D_CRT_SECURE_NO_WARNINGS "%~dp0bake.cpp" /Fe:bake.exe /Fo:bake.obj
