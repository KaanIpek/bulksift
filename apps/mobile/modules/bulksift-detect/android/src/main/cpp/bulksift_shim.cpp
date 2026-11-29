// The C shim, compiled for Android.
//
// ../ios/BulkSiftShim.mm is Objective-C++ in file extension only: it is there
// so that Xcode links it into a Swift pod, and its body is plain C++. Including
// it from a .cpp compiles that same body here as C++, instead of keeping a
// second copy of the argument checks and the buffer layout in step by hand.
//
// If that file ever grows real Objective-C, this stops compiling - which is the
// right moment to split the portable part out of it.
#include "BulkSiftShim.mm"
