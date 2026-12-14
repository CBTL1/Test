/PROG  CASEWAIT
/ATTR
OWNER		= MNEDITOR;
COMMENT		= "Case start handshake";
PROG_SIZE	= 0;
CREATE		= DATE 26-12-14  TIME 12:00:00;
MODIFIED	= DATE 26-12-14  TIME 12:00:00;
FILE_NAME	= ;
VERSION		= 0;
LINE_COUNT	= 0;
MEMORY_SIZE	= 0;
PROTECT		= READ_WRITE;
TCD:  STACK_SIZE	= 0,
      TASK_PRIORITY	= 50,
      TIME_SLICE	= 0,
      BUSY_LAMP_OFF	= 0,
      ABORT_REQUEST	= 0,
      PAUSE_REQUEST	= 0;
DEFAULT_GROUP	= *,*,*,*,*;
CONTROL_CODE	= 00000000 00000000;
/APPL
/MN
   1:  ! Case initialisation ;
   2:  ! Version 0.1.0 ;
   3:  ! M-10iD/12, R-30iB Plus ;
   4:  ! Ready for a case; PLC sets ;
   5:  ! GI1/GI2 and raises DI1 Case ;
   6:  ! start. ;
   7:  DO[2:Case busy]=OFF ;
   8:  DO[1:Ready]=ON ;
   9:  WAIT DI[1:Case start]=ON ;
  10:  R[1:Case]=GI[1:Case] ;
  11:  R[2:Param]=GI[2:Param] ;
  12:  R[3:Result]=0 ;
  13:  GO[3:Step]=0 ;
  14:  DO[1:Ready]=OFF ;
  15:  GO[1:Case echo]=R[1:Case] ;
  16:  DO[2:Case busy]=ON ;
  17:  ! PLC drops DI1 when it sees the ;
  18:  ! echo ;
  19:  WAIT DI[1:Case start]=OFF ;
/POS
/END
