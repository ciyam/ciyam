// Copyright (c) 2010-2012 CIYAM Pty. Ltd. ACN 093 704 539
// Copyright (c) 2012-2026 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

#ifdef PRECOMPILE_H
#  include "precompile.h"
#endif
#pragma hdrstop

//#define DEBUG

#include "ssl_socket.h"

#ifndef HAS_PRECOMPILED_STD_HEADERS
#  include <cstdio>
#  include <iostream>
#  include <stdexcept>
#  ifdef __GNUG__
#     include <poll.h>
#     include <csignal>
#  endif
#endif

#include <openssl/err.h>
#include <openssl/crypto.h>

using namespace std;

namespace
{

SSL_CTX* p_ctx = 0;

const char* p_pass = 0;

const size_t c_attempt_milliseconds = 25;

string g_issuer;
string g_subject;

#ifdef __GNUG__
void sigpipe_handle( int x ) { }
#endif

unsigned char g_tls_prefix[ ] = { 0x16, 0x03 };

int password_cb( char* buf, int num, int rwflag, void* userdata )
{
   ( void )rwflag;
   ( void )userdata;

   if( num < ( strlen( p_pass ) + 1 ) )
      return 0;

   strcpy( buf, p_pass );

   return strlen( p_pass );
}

#ifdef DEBUG
void print_cert_info( SSL* p_ssl )
{
   X509* p_cert = 0;

   X509_NAME* p_sub = 0;
   X509_NAME* p_issuer = 0;

   char buf[ 8192 ];

   cout << "Cipher: " << SSL_get_cipher( p_ssl ) << endl;

   p_cert = SSL_get_peer_certificate( p_ssl );

   if( !p_cert )
   {
      cout << "No peer certificate found\n";
      return;
   }

   cout << "Certificate information:\n";

   p_sub = X509_get_subject_name( p_cert );

   if( !p_sub )
      cout << "Could not find subject name in certificate" << endl;
   else
   {
      X509_NAME_oneline( p_sub, buf, sizeof( buf ) - 1 );

      cout << "Subject: " << buf << endl;
   }

   p_issuer = X509_get_issuer_name( p_cert );

   if( !p_issuer )
      cout << "Could not find issuer name in certificate" << endl;
   else
   {
      X509_NAME_oneline( p_issuer, buf, sizeof( buf ) - 1 );

      cout << "Issuer: " << buf << endl;
   }
}
#endif

}

static int g_server_session_id_context = 1;

#ifdef __GNUG__
#  define MUTEX_TYPE pthread_mutex_t
#  define MUTEX_SETUP( x ) pthread_mutex_init( &( x ), 0 )
#  define MUTEX_CLEANUP( x ) pthread_mutex_destroy( &( x ) )
#  define MUTEX_LOCK( x ) pthread_mutex_lock( &( x ) )
#  define MUTEX_UNLOCK( x ) pthread_mutex_unlock( &( x ) )
#  define THREAD_ID pthread_self( )
#endif

static MUTEX_TYPE* gp_mutex_buf = 0;

static void locking_function( int mode, int n, const char* p_file, int line )
{
   ( void )p_file;
   ( void )line;

   if( mode & CRYPTO_LOCK )
      MUTEX_LOCK( gp_mutex_buf[ n ] );
   else
      MUTEX_UNLOCK( gp_mutex_buf[ n ] );
}

static unsigned long id_function( )
{
   return ( unsigned long )THREAD_ID;
}

bool thread_setup( )
{
   gp_mutex_buf = ( MUTEX_TYPE * )malloc( CRYPTO_num_locks( ) * sizeof( MUTEX_TYPE ) );

   if( !gp_mutex_buf )
      return false;

   for( int i = 0; i < CRYPTO_num_locks( ); i++ )
      MUTEX_SETUP( gp_mutex_buf[ i ] );

   CRYPTO_set_id_callback( id_function );
   CRYPTO_set_locking_callback( locking_function );

   return true;
}

bool thread_cleanup( )
{
   if( !gp_mutex_buf )
      return false;

   CRYPTO_set_id_callback( 0 );
   CRYPTO_set_locking_callback( 0 );

   for( int i = 0; i < CRYPTO_num_locks( ); i++ )
      MUTEX_CLEANUP( gp_mutex_buf[ i ] );

   free( gp_mutex_buf );

   gp_mutex_buf = 0;

   return true;
}

void init_ssl( const char* p_keyfile, const char* p_password, const char* p_CA_List, bool multi_threaded )
{
   if( p_ctx )
      throw runtime_error( "init_ssl has already been called" );

   bool okay = true;

   if( multi_threaded )
      okay = thread_setup( );

   if( okay )
      okay = SSL_library_init( );

   if( !okay )
      throw runtime_error( "OpenSSL initialisation failed" );

   SSL_load_error_strings( );

#ifdef __GNUG__
   signal( SIGPIPE, sigpipe_handle );
#endif

   const SSL_METHOD* p_meth( SSLv23_method( ) );

   p_ctx = SSL_CTX_new( p_meth );

   if( !( SSL_CTX_use_certificate_chain_file( p_ctx, p_keyfile ) ) )
      throw runtime_error( "init_ssl: can't read certificate file" );

   p_pass = p_password;

   SSL_CTX_set_default_passwd_cb( p_ctx, password_cb );

   if( !( SSL_CTX_use_PrivateKey_file( p_ctx, p_keyfile, SSL_FILETYPE_PEM ) ) )
      throw runtime_error( "init_ssl: can't read key file (invalid password?)" );

   if( p_CA_List && !( SSL_CTX_load_verify_locations( p_ctx, p_CA_List, 0 ) ) )
      throw runtime_error( "init_ssl: can't read CA list" );

#if OPENSSL_VERSION_NUMBER < 0x00905100L
   SSL_CTX_set_verify_depth( p_ctx, 1 );
#endif

   SSL_CTX_set_session_id_context( p_ctx,
    ( const unsigned char* )&g_server_session_id_context, sizeof( g_server_session_id_context ) );

   SSL* p_ssl = SSL_new( p_ctx );

   // NOTE: Obtain issuer and subject information.
   if( p_ssl )
   {
      X509* p_cert = SSL_get_certificate( p_ssl );

      if( p_cert )
      {
         X509_NAME* p_issuer_name = X509_get_issuer_name( p_cert );
         X509_NAME* p_subject_name = X509_get_subject_name( p_cert );

         g_issuer = X509_NAME_oneline( p_issuer_name, nullptr, 0 );
         g_subject = X509_NAME_oneline( p_subject_name, nullptr, 0 );
      }

      SSL_free( p_ssl );
   }
}

void term_ssl( )
{
   if( gp_mutex_buf )
      thread_cleanup( );

   SSL_CTX_free( p_ctx );

   p_ctx = 0;
}

string own_cert_issuer( )
{
   return g_issuer;
}

string own_cert_subject( )
{
   return g_subject;
}

ssl_socket::ssl_socket( )
 : tcp_socket( ),
 p_ssl( 0 ),
 secure( false )
{
   p_ssl = SSL_new( p_ctx );
}

ssl_socket::ssl_socket( SOCKET socket )
 : tcp_socket( socket ),
 p_ssl( 0 ),
 secure( false )
{
   p_ssl = SSL_new( p_ctx );
}

ssl_socket::~ssl_socket( )
{
   if( p_ssl )
      SSL_free( p_ssl );
}

void ssl_socket::close( )
{
   secure = false;

   tcp_socket::close( );

   if( p_ssl )
      SSL_free( p_ssl );

   p_ssl = SSL_new( p_ctx );
}

string ssl_socket::crypto_cipher( ) const
{
   string retval;

   if( p_ssl )
   {
      const char* p_cipher = SSL_get_cipher( p_ssl );

      if( p_cipher )
      {
         retval = string( p_cipher );

#if OPENSSL_VERSION_NUMBER >= 0x30200000L
         // NOTE: If no cipher expects "(NONE)".
         if( retval.find( '(' ) == string::npos )
            retval += " (" + string( SSL_get0_group_name( p_ssl ) ) + ")";
#endif
      }
   }

   return retval;
}

void ssl_socket::ssl_accept( size_t timeout, bool* p_rc )
{
   if( secure )
      throw runtime_error( "SSL handshake has already been performed" );

   bool okay = true;

   SSL_set_fd( p_ssl, get_socket( ) );

   if( timeout )
   {
      set_non_blocking( );

      int rc = SSL_accept( p_ssl );

      while( rc < 0 )
      {
         int err = SSL_get_error( p_ssl, rc );

         if( ( err != SSL_ERROR_WANT_READ )
          && ( err != SSL_ERROR_WANT_WRITE ) )
            break;

         if( timeout <= c_attempt_milliseconds )
            break;

         timeout -= c_attempt_milliseconds;

         struct pollfd fds;

         fds.fd = socket;

         if( err == SSL_ERROR_WANT_READ )
            fds.events = POLLIN;
         else
            fds.events = POLLOUT;

         ::poll( &fds, 1, c_attempt_milliseconds );

         rc = SSL_accept( p_ssl );
      }

      if( rc <= 0 )
         okay = false;
      else
         set_blocking( );
   }
   else
   {
      if( SSL_accept( p_ssl ) <= 0 )
         okay = false;
   }

   if( okay )
   {
      secure = true;

      if( p_rc )
         *p_rc = true;
   }
   else
   {
      if( p_rc )
         *p_rc = false;
      else
         throw runtime_error( "SSL accept failure" );
   }
}

void ssl_socket::ssl_connect( size_t timeout, bool* p_rc )
{
   if( secure )
      throw runtime_error( "SSL handshake has already been performed" );

   bool okay = true;

   SSL_set_fd( p_ssl, socket );

   if( timeout )
   {
      set_non_blocking( );

      int rc = SSL_connect( p_ssl );

      while( rc < 0 )
      {
         int err = SSL_get_error( p_ssl, rc );

         if( ( err != SSL_ERROR_WANT_READ )
          && ( err != SSL_ERROR_WANT_WRITE ) )
            break;

         if( timeout <= c_attempt_milliseconds )
            break;

         timeout -= c_attempt_milliseconds;

         struct pollfd fds;

         fds.fd = socket;

         if( err == SSL_ERROR_WANT_READ )
            fds.events = POLLIN;
         else
            fds.events = POLLOUT;

         ::poll( &fds, 1, c_attempt_milliseconds );

         rc = SSL_connect( p_ssl );
      }

      if( rc <= 0 )
         okay = false;
      else
         set_blocking( );
   }
   else
   {
      if( SSL_connect( p_ssl ) <= 0 )
         okay = false;
   }

   if( okay )
   {
      secure = true;

      if( p_rc )
         *p_rc = true;
#ifdef DEBUG
      print_cert_info( p_ssl );
#endif
   }
   else
   {
      if( p_rc )
         *p_rc = false;
      else
         throw runtime_error( "SSL connect failure" );
   }
}

bool ssl_socket::is_tls_handshake( size_t timeout )
{
   bool retval = false;

   unsigned char buf[ 2 ];

   bool okay = true;

   if( peek( buf, sizeof( buf ), timeout ) == sizeof( buf ) )
   {
      // NOTE: Will assume a TLS handshake should occur if
      // the first two bytes match what would be expected.
      if( memcmp( buf, g_tls_prefix, sizeof( buf ) ) == 0 )
         retval = true;
   }
   else if( timeout )
      okay = has_input( timeout );

   if( !okay )
      throw runtime_error( "check handshake timeout" );

   return retval;
}

int ssl_socket::recv( unsigned char* buf, int buflen, size_t timeout )
{
   if( !secure )
      return tcp_socket::recv( buf, buflen, timeout );

   bool okay = true;

   timed_out = false;

   // NOTE: Need to test whether the SSL buffer is empty before testing the socket.
   if( timeout )
      okay = SSL_pending( p_ssl ) || has_input( timeout );

   int n = 0;

   if( !okay )
      timed_out = true;
   else if( input_limit && !SSL_pending( p_ssl ) )
      n = recv_limited( buf, buflen, timeout );
   else
      n = SSL_read( p_ssl, ( char* )buf, buflen );

   return n;
}

// NOTE: As "SSL_read" needs a whole record it will wait
// (for as long as that takes) if only part of a record
// has been sent. If there is an input limit then it can
// not be allowed to do so.
int ssl_socket::recv_limited( unsigned char* buf, int buflen, size_t timeout )
{
   int n = 0;

   set_non_blocking( );

   while( true )
   {
      ERR_clear_error( );

      n = SSL_read( p_ssl, ( char* )buf, buflen );

      if( n > 0 )
         break;

      bool okay = false;

      int err = SSL_get_error( p_ssl, n );

      n = 0;

      size_t wait = ( timeout ? timeout : input_limit_remaining( ) );

      if( err == SSL_ERROR_WANT_READ )
         okay = has_input( wait );
      else if( err == SSL_ERROR_WANT_WRITE )
         okay = can_output( min( wait, input_limit_remaining( ) ) );
      else
         break;

      if( !okay )
      {
         timed_out = true;

         break;
      }
   }

   set_blocking( );

   return n;
}

int ssl_socket::send( const unsigned char* buf, int buflen, size_t timeout )
{
   if( !secure )
      return tcp_socket::send( buf, buflen, timeout );

   bool okay = true;

   timed_out = false;

   if( timeout )
      okay = can_output( timeout );

   int n = 0;

   if( !okay )
      timed_out = true;
   else
      n = SSL_write( p_ssl, ( const char* )buf, buflen );

   return n;
}
