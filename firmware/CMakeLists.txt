cmake_minimum_required(VERSION 3.16)
if(LAPTIMER_STANDALONE_IDF)
    set(EXTRA_COMPONENT_DIRS "${CMAKE_CURRENT_LIST_DIR}/src")
endif()
include($ENV{IDF_PATH}/tools/cmake/project.cmake)
# One component lock per target: the component manager rewrites the lock's
# target field on every build, so a shared file would dirty the tree (and
# PROJECT_VER) whenever the other target is built.
idf_build_set_property(DEPENDENCIES_LOCK ${CMAKE_CURRENT_LIST_DIR}/dependencies.lock.${IDF_TARGET})
# The app version INFO reports, and the one the web flasher's manifest carries
# (.github/workflows/pages.yml runs the same git describe). Set at configure
# time, so a local incremental build can lag behind HEAD.
set(PROJECT_VER "laptimer-0.3.11")
set(FW_COMMIT_DATE "2026-12-04")
# Build only our component (PlatformIO calls src/ "src") and what it requires,
# not every component in ESP-IDF. __pio_env is PlatformIO's dummy component,
# which its builder needs. A new IDF dependency goes in src/CMakeLists.txt's
# REQUIRES.
set(COMPONENTS src)
if(NOT LAPTIMER_STANDALONE_IDF)
    list(APPEND COMPONENTS __pio_env)
endif()
project(widscan58)
