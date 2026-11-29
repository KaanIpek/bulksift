# The Android build of the detection core.
#
# There is no Android copy of the C++. The three core files and the C shim are
# compiled straight out of ../ios, which is itself kept byte-identical to
# packages/core/native by the parity suite - so the phone in either pocket runs
# the source the desktop tests ran. A third copy would be a third thing to
# forget to update.
cmake_minimum_required(VERSION 3.13)
project(bulksiftdetect CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

set(CORE ${CMAKE_CURRENT_SOURCE_DIR}/../ios)

add_library(bulksiftdetect SHARED
  src/main/cpp/bulksift_jni.cpp
  src/main/cpp/bulksift_shim.cpp
  ${CORE}/bulksift_detect.cpp
  ${CORE}/bulksift_describe.cpp
  ${CORE}/bulksift_match.cpp
)

target_include_directories(bulksiftdetect PRIVATE ${CORE})

target_compile_options(bulksiftdetect PRIVATE
  # Always optimised, debug builds included: this is the per-pixel loop, and an
  # unoptimised one is slower than the interpreter it replaces.
  -O2
  # No fused multiply-add. The port matches the TypeScript bit for bit because
  # it keeps JavaScript's arithmetic - every product rounded to a double before
  # it is added. On arm64 clang contracts `a * b + c` into one instruction with
  # one rounding unless told not to, and the desktop parity run (x64, where it
  # does not) would never see the difference.
  -ffp-contract=off
  -fvisibility=hidden
)

# Belt and braces for the 16 KB rule; see build.gradle.
target_link_options(bulksiftdetect PRIVATE "-Wl,-z,max-page-size=16384")
